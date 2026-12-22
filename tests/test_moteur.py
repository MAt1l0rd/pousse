"""Tests du moteur. C'est le seul module ou une erreur est silencieuse :
un mauvais intervalle ne plante pas, il tue une plante trois semaines plus tard.
"""

from datetime import date

from api import moteur

FICHE = {
    "arrosage": {"base_jours": 10, "hiver_facteur": 1.6, "min_jours": 5,
                 "max_jours": 30, "volume_ratio": 0.25},
    "fertilisation": {"base_jours": 21},
    "sans": ["nettoyage"],
}
REF = {"pot_diametre_cm": 18, "pot_matiere": "plastique", "pot_drainage": True, "coef_perso": 1.0}

ETE = date(2026, 7, 15)
HIVER = date(2026, 1, 15)


def test_saison():
    assert moteur.saison(ETE) == "ete"
    assert moteur.saison(HIVER) == "hiver"
    assert moteur.saison(date(2026, 3, 10)) == "mi-saison"


def test_condition_de_reference_ne_corrige_rien():
    jours, calcul = moteur.intervalle("arrosage", FICHE, REF, "moyenne", ETE)
    assert jours == 10
    assert len(calcul) == 1  # la base seule, aucun facteur applique


def test_hiver_espace_les_arrosages():
    ete, _ = moteur.intervalle("arrosage", FICHE, REF, "moyenne", ETE)
    hiver, calcul = moteur.intervalle("arrosage", FICHE, REF, "moyenne", HIVER)
    assert hiver > ete
    assert any(c["libelle"] == "hiver" for c in calcul)


def test_terre_cuite_seche_plus_vite():
    plastique, _ = moteur.intervalle("arrosage", FICHE, REF, "moyenne", ETE)
    terre = dict(REF, pot_matiere="terre_cuite")
    cuite, _ = moteur.intervalle("arrosage", FICHE, terre, "moyenne", ETE)
    assert cuite < plastique


def test_gros_pot_seche_plus_lentement():
    petit, _ = moteur.intervalle("arrosage", FICHE, dict(REF, pot_diametre_cm=12), "moyenne", ETE)
    gros, _ = moteur.intervalle("arrosage", FICHE, dict(REF, pot_diametre_cm=30), "moyenne", ETE)
    assert petit < gros


def test_faible_lumiere_espace_les_arrosages():
    forte, _ = moteur.intervalle("arrosage", FICHE, REF, "forte", ETE)
    faible, _ = moteur.intervalle("arrosage", FICHE, REF, "faible", ETE)
    assert faible > forte


def test_bornes_de_l_espece_respectees():
    fiche = dict(FICHE, arrosage=dict(FICHE["arrosage"], max_jours=12))
    jours, calcul = moteur.intervalle("arrosage", fiche, REF, "faible", HIVER)
    assert jours == 12
    assert any("plafond" in c["libelle"] for c in calcul)


def test_espece_sans_un_soin():
    assert moteur.echeance("nettoyage", FICHE, REF, "moyenne", None, ETE) is None
    assert moteur.echeance("rotation", FICHE, REF, "moyenne", None, ETE) is not None


def test_sans_historique_c_est_du_aujourd_hui():
    e = moteur.echeance("arrosage", FICHE, REF, "moyenne", None, ETE)
    assert e["due_le"] == ETE.isoformat()
    assert e["du"] is True


def test_retard_compte_les_jours():
    e = moteur.echeance("arrosage", FICHE, REF, "moyenne", date(2026, 7, 1), ETE)
    assert e["intervalle_jours"] == 10
    assert e["due_le"] == "2026-07-11"
    assert e["retard_jours"] == 4
    assert e["du"] is True


def test_pas_de_fertilisation_en_hiver():
    assert moteur.echeance("fertilisation", FICHE, REF, "moyenne", None, HIVER) is None
    assert moteur.echeance("fertilisation", FICHE, REF, "moyenne", None, ETE) is not None


def test_lumiere_mesuree_ecrase_l_estimation():
    # Fenetre sud collee : estimee forte...
    assert moteur.categorie_lumiere("sud", 0.3) == "forte"
    # ...mais une mesure a 300 lux dit faible, et la mesure gagne.
    assert moteur.categorie_lumiere("sud", 0.3, lux=300) == "faible"


def test_lumiere_estimee():
    assert moteur.categorie_lumiere("nord", 3.5) == "faible"
    assert moteur.categorie_lumiere("est", 1.0) == "vive_indirecte"
    assert moteur.categorie_lumiere("sud", 2.0, voilage=True) == "vive_indirecte"


def test_volume_arrosage():
    assert moteur.volume_arrosage_ml(18, 0.25) == 750
    assert moteur.volume_arrosage_ml(None, 0.25) is None


def test_rempotage_en_mois():
    jours, _ = moteur.intervalle("rempotage", {"rempotage": {"base_mois": 24}}, REF, "moyenne", ETE)
    assert 720 < jours < 740


def test_une_plante_neuve_ne_declenche_pas_cinq_taches():
    """Le jour 1 ne doit montrer que l'arrosage, pas toute la liste des soins."""
    dus = [t for t in moteur.TYPES
           if (e := moteur.echeance(t, FICHE, REF, "moyenne", None, ETE)) and e["du"]]
    assert dus == ["arrosage"]


# ── Rappels plutot qu'ordres ──────────────────────────────────────────

def test_arrosage_passe_par_trois_etats():
    """Passe l'intervalle : a verifier. Passe 1,5x : oublie. Seul `oublie`
    notifie — avant, la plante etait « a arroser » le jour pile."""
    dernier = date(2026, 7, 1)
    etat = lambda j: moteur.echeance("arrosage", FICHE, REF, "moyenne", dernier,  # noqa: E731
                                     date(2026, 7, j))["etat"]
    assert etat(10) == "ok"
    assert etat(11) == "a_verifier"   # 10 j
    assert etat(16) == "oublie"       # 15 j = 1,5 x 10


def test_le_rythme_reel_remplace_le_modele():
    """Trois ecarts de 14 j : l'app arrete de rappeler au bout de 10."""
    hist = [date(2026, 6, 1), date(2026, 6, 15), date(2026, 6, 29), date(2026, 7, 13)]
    e = moteur.echeance("arrosage", FICHE, REF, "moyenne", hist[-1], date(2026, 7, 24),
                        historique=hist)
    assert e["source"] == "appris"
    assert e["intervalle_jours"] == 14
    assert e["etat"] == "ok"


def test_abandon_de_l_app_n_est_pas_un_rythme():
    """Deux mois sans rien noter ne doivent pas faire croire a un arrosage
    tous les deux mois ; un double clic non plus a un arrosage quotidien."""
    hist = [date(2026, 3, 1), date(2026, 5, 1), date(2026, 5, 2),
            date(2026, 6, 1), date(2026, 6, 13)]
    assert moteur.rythme_appris(hist, ETE, 10) is None  # 2 ecarts valides seulement


def test_pas_encore_sec_repousse_le_rappel():
    dernier = date(2026, 7, 1)
    sans = moteur.echeance("arrosage", FICHE, REF, "moyenne", dernier, date(2026, 7, 12))
    avec = moteur.echeance("arrosage", FICHE, REF, "moyenne", dernier, date(2026, 7, 12),
                           verifie_le=date(2026, 7, 12))
    assert sans["etat"] == "a_verifier"
    assert avec["etat"] == "ok"
    assert avec["due_le"] == "2026-07-15"   # 12 + max(2, 3)
