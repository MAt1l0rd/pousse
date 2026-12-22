"""Tests de l'API. Un seul sujet ici : les contrats que des clients EXTERNES
appellent, et sur lesquels on n'a aucune visibilite quand ils cassent.
"""

import os
import tempfile
from pathlib import Path

os.environ["POUSSE_DB"] = str(Path(tempfile.mkdtemp()) / "test.db")
os.environ["POUSSE_NTFY_TOPIC"] = ""  # aucune notification pendant les tests

from fastapi.testclient import TestClient  # noqa: E402

from api.main import app  # noqa: E402


def test_tout_fait_accepte_un_post_sans_content_type():
    """⭐ La regression qui a rendu le bouton de notification muet.

    Un bouton d'action ntfy envoie un POST **sans en-tete Content-Type**.
    Avec un parametre `Body()` sur la route, FastAPI repondait 422 — et cote
    telephone, rien ne se passait et aucune erreur ne s'affichait.
    """
    with TestClient(app) as c:
        r = c.post("/api/soins/tout-fait")
        assert r.status_code == 200, r.text
        assert r.json()["ok"] is True


def test_tout_fait_est_idempotente():
    with TestClient(app) as c:
        c.post("/api/soins/tout-fait")
        r = c.post("/api/soins/tout-fait")
        assert r.json()["faits"] == 0


def test_le_seed_reel_se_charge():
    """Attrape une faute de frappe dans seed.yaml avant le deploiement."""
    with TestClient(app) as c:
        r = c.get("/api/health")
        assert r.status_code == 200
        assert r.json()["plantes"] > 0


def test_badges_pour_le_dashboard():
    with TestClient(app) as c:
        b = c.get("/api/badges").json()
        assert {"dus", "retard", "plantes", "items", "prochain"} <= set(b)


def test_photo_absente_ne_casse_rien():
    """Sans fichier depose, le champ vaut None — jamais une image cassee."""
    with TestClient(app) as c:
        for p in c.get("/api/plantes").json():
            assert p["photo"] is None or p["photo"].startswith("/photos/")


def test_chaque_plante_a_un_badge_de_lumiere():
    """Le badge est le raccourci visuel ; une espece sans badge passerait
    inapercue dans l'interface."""
    with TestClient(app) as c:
        for p in c.get("/api/plantes").json():
            fiche = c.get(f"/api/plantes/{p['id']}").json()
            assert fiche["lumiere_badge"], f"{p['nom']} n'a pas de badge"


# ── Journal ──────────────────────────────────────────────────────────
#
# Ces tests suivent le contrat que l'interface consomme reellement. Un champ
# manquant ici ne provoque aucune erreur cote navigateur : il produit une page
# qui a l'air correcte et qui ment. C'est ce qui les rend necessaires.


def _une_plante(c) -> int:
    return c.get("/api/plantes").json()[0]["id"]


def test_liste_des_plantes_porte_ce_que_l_accueil_exige():
    """`cle` sert a choisir l'illustration, `lumiere_badge` s'affiche sur la
    vignette, et `prochain.du` pilote l'etat « a faire » de la carte."""
    with TestClient(app) as c:
        for p in c.get("/api/plantes").json():
            assert p["cle"], "l'illustration se choisit sur la cle"
            assert p["lumiere_badge"], f"{p['nom']} sans badge de lumiere"
            if p["prochain"] is not None:
                assert "du" in p["prochain"], "sans `du`, aucune carte ne s'allume"


def test_la_fiche_renvoie_un_journal_pas_un_historique():
    with TestClient(app) as c:
        fiche = c.get(f"/api/plantes/{_une_plante(c)}").json()
        assert "journal" in fiche and "historique" not in fiche
        assert fiche["cle"]


def test_entree_complete_puis_relecture():
    with TestClient(app) as c:
        pid = _une_plante(c)
        creee = c.post("/api/journal", json={
            "plante_id": pid, "type": "observation", "date": "2026-08-20",
            "note": "un peu sec", "symptomes": ["feuilles-seches"],
            "mesures": {"hauteur_cm": 32.5, "feuilles": 11}}).json()

        # L'interface enchaine sur l'envoi de la photo : l'id est indispensable.
        assert creee["id"] and creee["type_label"] == "Observation"
        assert creee["mesures"] == {"hauteur_cm": 32.5, "feuilles": 11}
        assert creee["symptomes"] == ["feuilles-seches"]
        assert creee["photos"] == []

        relue = next(e for e in c.get(f"/api/plantes/{pid}").json()["journal"]
                     if e["id"] == creee["id"])
        assert relue["date"] == "2026-08-20" and relue["note"] == "un peu sec"


def test_mesures_absentes_donnent_null_et_non_un_objet_vide():
    """Le cas courant : une entree sans rien d'autre qu'un type et une date."""
    with TestClient(app) as c:
        e = c.post("/api/journal", json={"plante_id": _une_plante(c),
                                         "type": "arrosage"}).json()
        assert e["mesures"] is None and e["symptomes"] == []


def test_symptome_inconnu_refuse():
    with TestClient(app) as c:
        r = c.post("/api/journal", json={"plante_id": _une_plante(c),
                                         "type": "observation",
                                         "symptomes": ["feuille-jaune"]})
        assert r.status_code == 400


def test_observation_se_journalise_mais_ne_se_planifie_pas():
    with TestClient(app) as c:
        pid = _une_plante(c)
        c.post("/api/journal", json={"plante_id": pid, "type": "observation"})
        fiche = c.get(f"/api/plantes/{pid}").json()
        assert "observation" not in [s["type"] for s in fiche["soins"]]


def test_date_future_refusee():
    with TestClient(app) as c:
        r = c.post("/api/journal", json={"plante_id": _une_plante(c),
                                         "type": "arrosage", "date": "2099-01-01"})
        assert r.status_code == 400


def test_corriger_puis_supprimer():
    with TestClient(app) as c:
        pid = _une_plante(c)
        sid = c.post("/api/journal", json={"plante_id": pid,
                                           "type": "arrosage"}).json()["id"]

        assert c.patch(f"/api/journal/{sid}", json={
            "note": "corrige", "date": "2026-08-15",
            "mesures": {"hauteur_cm": 40, "feuilles": None}}).status_code == 200
        e = next(x for x in c.get(f"/api/plantes/{pid}").json()["journal"]
                 if x["id"] == sid)
        assert e["note"] == "corrige" and e["date"] == "2026-08-15"
        assert e["mesures"]["hauteur_cm"] == 40

        assert c.delete(f"/api/journal/{sid}").status_code == 200
        assert c.delete(f"/api/journal/{sid}").status_code == 404


def test_plusieurs_photos_sur_une_entree():
    import io

    from PIL import Image

    def jpeg(taille):
        tampon = io.BytesIO()
        Image.new("RGB", taille, (20, 90, 40)).save(tampon, "JPEG")
        return tampon.getvalue()

    with TestClient(app) as c:
        pid = _une_plante(c)
        sid = c.post("/api/journal", json={"plante_id": pid,
                                           "type": "observation"}).json()["id"]
        for _ in range(2):
            # Le champ multipart s'appelle `photo` : c'est ce qu'envoie
            # `journalPhoto()` dans web/lib/api.js.
            r = c.post(f"/api/journal/{sid}/photo",
                       files={"photo": ("p.jpg", jpeg((3000, 2000)), "image/jpeg")})
            assert r.status_code == 200, r.text

        e = next(x for x in c.get(f"/api/plantes/{pid}").json()["journal"]
                 if x["id"] == sid)
        assert len(e["photos"]) == 2, "les photos doivent s'empiler, pas s'ecraser"

        from api.main import JOURNAL_PHOTOS
        img = Image.open(JOURNAL_PHOTOS / Path(e["photos"][0]).name)
        assert max(img.size) <= 1200, "la photo aurait du etre redimensionnee"


def test_le_code_n_est_jamais_mis_en_cache():
    """Un deploiement doit se voir. Sur une PWA ajoutee a l'ecran d'accueil,
    un module ES en cache fait passer une mise a jour totalement inapercue."""
    with TestClient(app) as c:
        # Le document surtout : c'est lui qui porte les URL tamponnees des
        # modules. Mis en cache, il annule tout le reste.
        assert "no-store" in c.get("/").headers["cache-control"]
        assert c.get("/app.js").headers["cache-control"] == "no-cache"
        assert c.get("/styles.css").headers["cache-control"] == "no-cache"
        # La fonte, elle, ne change jamais : on la garde longtemps. Cible
        # deliberement stable — une photo peut etre deplacee, pas la fonte.
        police = c.get("/fonts/cormorant-garamond.woff2")
        assert police.status_code == 200
        assert "max-age" in police.headers["cache-control"]


# ── Emplacements ─────────────────────────────────────────────────────

def test_creer_un_emplacement_et_y_deplacer_une_plante():
    with TestClient(app) as c:
        cree = c.post("/api/emplacements", json={
            "nom": "Étagère du fond", "piece": "Chambre bleue",
            "orientation": "nord", "distance_m": 3.5}).json()
        assert cree["cle"] == "chambre-bleue-etagere-du-fond", cree
        assert cree["lumiere"] == "faible"

        pid = _une_plante(c)
        assert c.put(f"/api/plantes/{pid}/emplacement",
                     json={"emplacement": cree["cle"]}).status_code == 200

        fiche = c.get(f"/api/plantes/{pid}").json()
        assert fiche["piece"] == "Chambre bleue"
        assert fiche["emplacement"] == "Étagère du fond"
        assert fiche["emplacement_lumiere"] == "Faible"


def test_deplacer_change_les_intervalles():
    """Un déplacement n'est pas cosmétique : moins de lumière = on arrose moins."""
    with TestClient(app) as c:
        plein = c.post("/api/emplacements", json={
            "nom": "Rebord test", "piece": "Test", "orientation": "sud",
            "distance_m": 0}).json()
        sombre = c.post("/api/emplacements", json={
            "nom": "Coin test", "piece": "Test", "orientation": "nord",
            "distance_m": 4}).json()

        pid = _une_plante(c)

        def intervalle():
            soins = c.get(f"/api/plantes/{pid}").json()["soins"]
            return next(s["intervalle_jours"] for s in soins if s["type"] == "arrosage")

        c.put(f"/api/plantes/{pid}/emplacement", json={"emplacement": plein["cle"]})
        au_soleil = intervalle()
        c.put(f"/api/plantes/{pid}/emplacement", json={"emplacement": sombre["cle"]})
        assert intervalle() > au_soleil


def test_le_seed_ne_ramene_pas_une_plante_deplacee():
    """⭐ Sans le drapeau `emplacement_manuel`, le prochain redémarrage
    resynchroniserait seed.yaml et remettrait la plante à sa place d'origine —
    en silence, des heures plus tard."""
    from api import db as base
    with TestClient(app) as c:
        e = c.post("/api/emplacements", json={
            "nom": "Ailleurs", "piece": "Ailleurs", "orientation": "est",
            "distance_m": 1}).json()
        pid = _une_plante(c)
        c.put(f"/api/plantes/{pid}/emplacement", json={"emplacement": e["cle"]})

        base.init()  # ce que fait chaque demarrage du conteneur

        assert c.get(f"/api/plantes/{pid}").json()["emplacement"] == "Ailleurs"


def test_emplacement_en_double_refuse():
    with TestClient(app) as c:
        corps = {"nom": "Doublon", "piece": "Salon", "orientation": "sud"}
        assert c.post("/api/emplacements", json=corps).status_code == 200
        assert c.post("/api/emplacements", json=corps).status_code == 409


def test_orientation_inconnue_refusee():
    with TestClient(app) as c:
        r = c.post("/api/emplacements", json={"nom": "X", "piece": "Y",
                                              "orientation": "nord-nord-ouest"})
        assert r.status_code == 400


def test_supprimer_un_emplacement_refuse_tant_qu_il_est_occupe():
    with TestClient(app) as c:
        e = c.post("/api/emplacements", json={"nom": "Ephemere", "piece": "Debarras",
                                              "orientation": "nord"}).json()
        pid = _une_plante(c)
        c.put(f"/api/plantes/{pid}/emplacement", json={"emplacement": e["cle"]})

        assert c.delete(f"/api/emplacements/{e['cle']}").status_code == 409

        c.put(f"/api/plantes/{pid}/emplacement", json={"emplacement": None})
        assert c.delete(f"/api/emplacements/{e['cle']}").status_code == 200
        assert c.delete(f"/api/emplacements/{e['cle']}").status_code == 404


def test_le_besoin_de_lumiere_est_une_donnee_pas_un_emoji():
    """L'interface dessine des symboles : elle doit lire un niveau, jamais
    compter des caracteres dans une chaine."""
    with TestClient(app) as c:
        for p in c.get("/api/plantes").json():
            lum = p["lumiere_besoin"]
            assert lum["niveau"] in (0, 1, 2, 3), p["nom"]
            assert lum["label"], p["nom"]
            assert isinstance(lum["ombre_ok"], bool)


# ── Ajout d'une plante (phase 4) ──────────────────────────────────────

FICHE_IA = {
    "cle": "alocasia-zebrina", "nom_fr": "Alocasia zebrina",
    "nom_latin": "Alocasia zebrina", "confiance": 0.9,
    "arrosage": {"base_jours": 6, "hiver_facteur": 1.6, "min_jours": 4,
                 "max_jours": 18, "volume_ratio": 0.25, "comment": "Laisser sécher…"},
    "fertilisation": {"base_jours": 21}, "rempotage": {"base_mois": 18},
    "sans": ["nettoyage"], "lumiere_niveau": 2, "lumiere_label": "Vive indirecte",
    "lumiere_ombre_ok": False, "lumiere_restriction": "soleil direct",
    "lumiere_texte": "Lumière vive indirecte.", "toxique_animaux": True,
    "dessin_proche": "monstera-adansonii",
}


def test_creer_une_plante_depuis_une_fiche_relue():
    with TestClient(app) as c:
        avant = len(c.get("/api/plantes").json())
        r = c.post("/api/plantes", json={
            "fiche": FICHE_IA, "nom": "Alocasia du salon",
            "pot_diametre_cm": 14, "pot_matiere": "plastique",
            "dernier_arrosage": "2026-08-30"})
        assert r.status_code == 200, r.text

        liste = c.get("/api/plantes").json()
        assert len(liste) == avant + 1
        creee = next(p for p in liste if p["id"] == r.json()["id"])
        assert creee["lumiere_besoin"]["niveau"] == 2

        # Le premier arrosage compte : sans lui, la plante serait due jour 1.
        fiche = c.get(f"/api/plantes/{creee['id']}").json()
        arrosage = next(s for s in fiche["soins"] if s["type"] == "arrosage")
        assert arrosage["dernier_le"] == "2026-08-30"


def test_la_plante_ajoutee_survit_a_un_redemarrage():
    """⭐ La resynchronisation de seed.yaml desactive tout ce qu'elle ne
    connait pas. Sans le garde-fou `source='app'`, une plante ajoutee dans
    l'interface disparaitrait au prochain demarrage du conteneur — en
    silence, et des heures plus tard."""
    from api import db as base
    with TestClient(app) as c:
        pid = c.post("/api/plantes", json={
            "fiche": {**FICHE_IA, "cle": "hoya-kerrii"},
            "nom": "Hoya coeur", "pot_diametre_cm": 8,
            "pot_matiere": "plastique"}).json()["id"]

        base.init()          # exactement ce que fait chaque demarrage

        assert any(p["id"] == pid for p in c.get("/api/plantes").json())
        assert "hoya-kerrii" in base.especes()


def test_deux_plantes_du_meme_nom_ne_se_marchent_pas_dessus():
    with TestClient(app) as c:
        corps = {"fiche": FICHE_IA, "nom": "Jumelle", "pot_matiere": "plastique"}
        a = c.post("/api/plantes", json=corps).json()
        b = c.post("/api/plantes", json=corps).json()
        assert a["cle"] != b["cle"], "la seconde doit obtenir sa propre cle"


def test_creation_refusee_sans_fiche_exploitable():
    with TestClient(app) as c:
        r = c.post("/api/plantes", json={"nom": "Mystere",
                                         "fiche": {"cle": "inconnue-xyz"}})
        assert r.status_code == 400


def test_identifier_sans_cle_le_dit_franchement():
    """Mieux vaut un 503 lisible qu'une fiche inventee."""
    from api import ia as moteur_ia
    vraie = moteur_ia.CLE
    moteur_ia.CLE = ""
    try:
        with TestClient(app) as c:
            assert c.get("/api/ia/etat").json()["disponible"] is False
            r = c.post("/api/identifier", files={"photos": ("p.jpg", b"x", "image/jpeg")})
            assert r.status_code == 503
    finally:
        moteur_ia.CLE = vraie


def test_une_espece_ajoutee_herite_d_une_silhouette():
    """Sans dessin a la main, la plante doit tomber sur une silhouette
    existante — pas sur le dessin generique."""
    with TestClient(app) as c:
        pid = c.post("/api/plantes", json={
            "fiche": {**FICHE_IA, "cle": "alocasia-macrorrhiza",
                      "dessin_proche": "monstera-adansonii"},
            "nom": "Grande Alocasia", "pot_matiere": "plastique"}).json()["id"]
        assert c.get(f"/api/plantes/{pid}").json()["dessin"] == "monstera-adansonii"
        liste = next(p for p in c.get("/api/plantes").json() if p["id"] == pid)
        assert liste["dessin"] == "monstera-adansonii"


def test_une_espece_nouvelle_recoit_un_dessin_ancre_sur_les_photos(monkeypatch):
    """Sans ce branchement, une espece inconnue tombait sur la silhouette de
    repli la plus proche — un sansevieria pour un croton. Les parametres
    generes doivent traverser jusqu'a la lecture de la plante creee."""
    from api import ia as moteur_ia

    params = {"pot": {"teinte": "noir", "largeur": 30, "hauteur": 40},
              "feuilles": [{"forme": "feuille", "angle": 0, "longueur": 50,
                            "teinte": "moyenne", "nervure": "sombre"}]}
    vue = []

    monkeypatch.setattr(moteur_ia, "CLE", "test")
    monkeypatch.setattr(moteur_ia, "identifier",
                        lambda photos, indice=None: {
                            **FICHE_IA, "cle": "testus-parametricus",
                            "nom_fr": "Testus", "nom_latin": "Testus parametricus"})
    monkeypatch.setattr(moteur_ia, "parametres_dessin",
                        lambda description, photos=None: vue.append(description) or params)

    with TestClient(app) as c:
        r = c.post("/api/identifier", files={"photos": ("p.jpg", b"x", "image/jpeg")})
        assert r.status_code == 200, r.text
        fiche = r.json()["fiche"]
        assert fiche["dessin_parametres"] == params
        assert vue == ["Testus (Testus parametricus)"]

        # Le champ doit survivre a la creation : il est stocke dans la fiche
        # JSON de l'espece, donc sans migration de schema.
        pid = c.post("/api/plantes", json={
            "fiche": fiche, "nom": "Testus", "pot_matiere": "plastique"}).json()["id"]
        assert c.get(f"/api/plantes/{pid}").json()["dessin_parametres"] == params


def test_un_dessin_qui_echoue_ne_casse_pas_l_identification(monkeypatch):
    """Le dessin est un supplement, pas une condition."""
    from api import ia as moteur_ia

    def boum(description, photos=None):
        raise moteur_ia.IAIndisponible("503 simule")

    monkeypatch.setattr(moteur_ia, "CLE", "test")
    monkeypatch.setattr(moteur_ia, "identifier",
                        lambda photos, indice=None: {
                            **FICHE_IA, "cle": "pannus-simulatus",
                            "nom_fr": "Pannus", "nom_latin": "Pannus simulatus"})
    monkeypatch.setattr(moteur_ia, "parametres_dessin", boum)

    with TestClient(app) as c:
        r = c.post("/api/identifier", files={"photos": ("p.jpg", b"x", "image/jpeg")})
        assert r.status_code == 200, r.text
        fiche = r.json()["fiche"]
        assert fiche["dessin_parametres"] is None
        assert fiche["dessin_proche"] == "monstera-adansonii"


def test_une_photo_d_iphone_est_redressee_avant_l_envoi():
    """⭐ Un iPhone enregistre toujours le meme buffer paysage et range la
    rotation dans une balise EXIF. Sans redressement, le modele recevait la
    plante COUCHEE — invisible pour nous, puisque tout visualiseur redresse
    l'image tout seul."""
    import io

    from PIL import Image

    from api import ia as moteur_ia

    tampon = io.BytesIO()
    couchee = Image.new("RGB", (40, 10), "green")
    exif = couchee.getexif()
    exif[274] = 6                      # « pivoter de 90° », comme un iPhone
    couchee.save(tampon, format="JPEG", exif=exif)

    assert Image.open(io.BytesIO(tampon.getvalue())).size == (40, 10), \
        "PIL n'applique pas l'EXIF tout seul — c'est bien le piege"
    assert moteur_ia._ouvrir(tampon.getvalue()).size == (10, 40)


def test_tous_les_429_ne_se_valent_pas():
    """⭐ Un quota PAR MINUTE se rouvre tout seul, et l'API dit au bout de
    combien de secondes ; une limite a 0 est un acces absent, qu'aucune
    attente n'ouvrira. Les confondre coutait un diagnostic entier — le
    docteur abandonnait alors qu'il suffisait d'attendre treize secondes."""
    from api import ia as moteur_ia

    minute = Exception("429 RESOURCE_EXHAUSTED ... limit: 20 ... "
                       "Please retry in 13.4s")
    jour = Exception("429 RESOURCE_EXHAUSTED ... limit: 20 ... "
                     "'quotaId': 'GenerateRequestsPerDayPerProjectPerModel' ... "
                     "Please retry in 27.8s")
    mur = Exception("429 RESOURCE_EXHAUSTED ... limit: 0, model: flash-image")

    assert moteur_ia._action(minute) == "attendre"
    # ⚠️ Le quota journalier annonce lui aussi un retryDelay court : s'y fier
    # ferait attendre une minute pour rien avant le meme echec.
    assert moteur_ia._action(jour) == "suivant"
    assert moteur_ia._action(mur) == "suivant"
    assert moteur_ia._action(Exception("400 INVALID_ARGUMENT")) == "arret"
    assert moteur_ia._action(Exception("503 UNAVAILABLE")) == "suivant"
    assert moteur_ia._action(TimeoutError("read timed out")) == "suivant"

    # On attend ce que l'API demande, pas un chiffre invente.
    assert abs(moteur_ia._attente(minute, 1) - 14.4) < 0.01
    assert moteur_ia._attente(Exception("503 UNAVAILABLE"), 2) == 10


def _faux_client(monkeypatch, *reponses):
    """Remplace le client Gemini : chaque reponse est une exception (levee)
    ou un dict (rendu en JSON)."""
    import json
    from types import SimpleNamespace

    from api import ia as moteur_ia

    appels, pauses, file = [], [], list(reponses)

    def generate_content(*, model, contents, config):
        appels.append(model)
        r = file.pop(0)
        if isinstance(r, Exception):
            raise r
        return SimpleNamespace(text=json.dumps(r))

    def faux_client():
        return SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))

    monkeypatch.setattr(moteur_ia, "CLE", "test")
    monkeypatch.setattr(moteur_ia, "MODELES", ["m1", "m2", "m3"])
    monkeypatch.setattr(moteur_ia, "_client", faux_client)
    monkeypatch.setattr(moteur_ia.time, "sleep", pauses.append)
    return appels, pauses


def test_la_cascade_par_defaut_est_celle_de_la_spec():
    from api import ia as moteur_ia
    attendue = ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]
    assert moteur_ia.CASCADE_GEMINI == attendue


def test_un_503_passe_au_modele_suivant_sans_reprise(monkeypatch):
    from api import ia as moteur_ia
    appels, pauses = _faux_client(monkeypatch, Exception("503 UNAVAILABLE"), {"ok": 1})
    assert moteur_ia._appel("p", [], {"type": "OBJECT"}) == {"ok": 1}
    assert (appels, pauses) == (["m1", "m2"], [])


def test_un_429_par_minute_attend_puis_reprend_le_meme_modele(monkeypatch):
    from api import ia as moteur_ia
    appels, pauses = _faux_client(
        monkeypatch, Exception("429 RESOURCE_EXHAUSTED ... Please retry in 2.0s"), {"ok": 1})
    assert moteur_ia._appel("p", [], {"type": "OBJECT"}) == {"ok": 1}
    assert (appels, pauses) == (["m1", "m1"], [3.0])


def test_un_429_du_jour_passe_au_suivant_sans_attendre(monkeypatch):
    from api import ia as moteur_ia
    jour = Exception("429 RESOURCE_EXHAUSTED 'quotaId': 'GenerateRequestsPerDayPerProjectPerModel' "
                     "Please retry in 27.8s")
    appels, pauses = _faux_client(monkeypatch, jour, {"ok": 1})
    assert moteur_ia._appel("p", [], {"type": "OBJECT"}) == {"ok": 1}
    assert (appels, pauses) == (["m1", "m2"], [])


def test_un_400_arrete_sans_essayer_les_autres_modeles(monkeypatch):
    import pytest

    from api import ia as moteur_ia
    appels, _ = _faux_client(monkeypatch, Exception("400 INVALID_ARGUMENT"))
    with pytest.raises(moteur_ia.IAIndisponible):
        moteur_ia._appel("p", [], {"type": "OBJECT"})
    assert appels == ["m1"]


def test_tous_les_modeles_echouent(monkeypatch):
    import pytest

    from api import ia as moteur_ia
    appels, _ = _faux_client(monkeypatch, Exception("503 UNAVAILABLE"),
                             TimeoutError("read timed out"), Exception("404 NOT_FOUND"))
    with pytest.raises(moteur_ia.IAIndisponible):
        moteur_ia._appel("p", [], {"type": "OBJECT"})
    assert appels == ["m1", "m2", "m3"]


def test_date_future_refusee_avant_toute_ecriture():
    """⭐ Le formulaire proposait demain le soir (date UTC) : le serveur
    refusait la date APRES avoir cree la plante, qui restait sans premier
    arrosage — donc due le jour meme, exactement ce qu'on voulait eviter."""
    with TestClient(app) as c:
        avant = len(c.get("/api/plantes").json())
        r = c.post("/api/plantes", json={
            "fiche": {**FICHE_IA, "cle": "ceropegia-woodii"},
            "nom": "Trop tot", "dernier_arrosage": "2099-01-01"})
        assert r.status_code == 400
        assert len(c.get("/api/plantes").json()) == avant, \
            "aucune plante ne doit rester derriere une date refusee"


def test_chaque_espece_du_seed_a_une_silhouette():
    """L'invariant porte sur les FICHES du seed, pas sur les plantes : la
    premiere version de ce test parcourait /api/plantes et echouait sur les
    plantes creees par les autres tests, dont les fiches sont bricolees."""
    import yaml

    from api import db as base
    seed = yaml.safe_load(base.SEED_PATH.read_text(encoding="utf-8"))
    sans = [c for c, f in seed["especes"].items() if not f.get("dessin_proche")]
    assert not sans, f"especes sans silhouette : {sans}"


# ── Docteur plante ───────────────────────────────────────────────────

def test_docteur_sans_cle_le_dit_franchement():
    from api import ia as moteur_ia
    vraie = moteur_ia.CLE
    moteur_ia.CLE = ""
    try:
        with TestClient(app) as c:
            for route in ("/api/docteur/questions", "/api/docteur/diagnostic"):
                r = c.post(route, files={"photos": ("p.jpg", b"x", "image/jpeg")})
                assert r.status_code == 503, route
    finally:
        moteur_ia.CLE = vraie


def test_docteur_refuse_des_reponses_illisibles():
    """Le second appel recoit les reponses en JSON dans un champ multipart :
    une chaine cassee doit donner un 400 lisible, pas une trace."""
    with TestClient(app) as c:
        r = c.post("/api/docteur/diagnostic",
                   files={"photos": ("p.jpg", b"x", "image/jpeg")},
                   data={"reponses": "{pas du json"})
        assert r.status_code in (400, 503)


def test_docteur_exige_une_photo():
    with TestClient(app) as c:
        assert c.post("/api/docteur/questions", data={"description": "ca va mal"}
                      ).status_code == 422


# ── Modifier, archiver, colocs, portrait ──────────────────────────────

def test_modifier_puis_archiver_survit_au_redemarrage():
    """Le seed se resynchronise a chaque demarrage : sans verrou, une
    correction faite dans l'app serait annulee en silence."""
    from api import db
    with TestClient(app) as c:
        p = c.get("/api/plantes").json()[0]
        assert c.patch(f"/api/plantes/{p['id']}", json={"nom": "Corrigée"}).status_code == 200
        db.init()
        assert c.get(f"/api/plantes/{p['id']}").json()["nom"] == "Corrigée"

        assert c.delete(f"/api/plantes/{p['id']}").status_code == 200
        db.init()
        assert p["id"] not in [x["id"] for x in c.get("/api/plantes").json()]
        assert p["id"] in [x["id"] for x in c.get("/api/plantes?vue=archivees").json()]

        c.post(f"/api/plantes/{p['id']}/restaurer")
        assert p["id"] in [x["id"] for x in c.get("/api/plantes").json()]


def test_les_plantes_des_colocs_ne_rappellent_jamais():
    from api import main
    with TestClient(app) as c:
        p = c.get("/api/plantes").json()[1]
        c.patch(f"/api/plantes/{p['id']}", json={"responsable": "coloc"})
        assert p["id"] not in [x["id"] for x in c.get("/api/plantes").json()]
        assert p["id"] in [x["id"] for x in c.get("/api/plantes?vue=colocs").json()]
        from api import db
        con = db.connexion()
        assert p["id"] not in [i["plante_id"] for i in main._items_du_jour(con, main.aujourdhui())]
        con.close()


def test_les_plantes_d_exemple_ont_une_vraie_photo():
    with TestClient(app) as c:
        exemples = [p for p in c.get("/api/plantes").json()
                    if (p["portrait"] or "").startswith("/exemples/")]
        assert exemples
        for p in exemples:
            assert p["portrait_carte"].endswith(".carte.webp")
            for url in (p["portrait"], p["portrait_carte"]):
                assert c.get(url).headers["content-type"] == "image/webp"
        # Retirer la photo tient apres un redemarrage : l'app est maitre.
        pid = exemples[-1]["id"]
        assert c.delete(f"/api/plantes/{pid}/portrait").status_code == 200
    with TestClient(app) as c:
        assert c.get(f"/api/plantes/{pid}").json()["portrait"] is None


def test_portrait_refuse_une_photo_non_detouree():
    import io

    from PIL import Image
    with TestClient(app) as c:
        pid = c.get("/api/plantes").json()[0]["id"]
        brut = io.BytesIO()
        Image.new("RGB", (50, 80), "green").save(brut, "JPEG")
        r = c.post(f"/api/plantes/{pid}/portrait", files={"photo": ("p.jpg", brut.getvalue())})
        assert r.status_code == 400

        png = io.BytesIO()
        img = Image.new("RGBA", (200, 300), (0, 0, 0, 0))
        img.paste((60, 140, 70, 255), (50, 40, 150, 280))
        img.save(png, "PNG")
        r = c.post(f"/api/plantes/{pid}/portrait", files={"photo": ("p.png", png.getvalue())})
        assert r.status_code == 200, r.text
        assert c.get(r.json()["portrait"]).status_code == 200
        # La grille et la fiche recoivent des WebP, jamais le PNG maitre.
        fiche = c.get(f"/api/plantes/{pid}").json()
        assert fiche["portrait"].endswith(".webp")
        assert fiche["portrait_carte"].endswith(".carte.webp")
        servi = c.get(fiche["portrait_carte"])
        assert servi.headers["content-type"] == "image/webp"
        assert "immutable" in servi.headers["cache-control"]


def test_le_code_tamponne_est_immuable_et_compresse():
    with TestClient(app) as c:
        tamponne = c.get("/styles.css?v=20261102", headers={"Accept-Encoding": "gzip"})
        assert "immutable" in tamponne.headers["cache-control"]
        assert tamponne.headers["content-encoding"] == "gzip"
        # Sans tampon (developpement), on revalide toujours.
        assert c.get("/styles.css").headers["cache-control"] == "no-cache"
        assert "immutable" not in c.get("/index.html?v=1").headers["cache-control"]


def test_les_entrees_absurdes_sont_refusees_proprement():
    with TestClient(app) as c:
        # Plus de 500 au lieu d'un 400 : l'interface affiche un vrai message.
        assert c.post("/api/soin", json={"plante_id": "abc", "type": "arrosage"}).status_code == 400
        assert c.post("/api/soin", json={"type": "arrosage", "note": "x" * 5000}).status_code == 400
        assert c.get("/api/journal?limite=100000").status_code == 422
        # Une lecture n'ecrit jamais.
        assert c.get("/api/seed-rapport").status_code in (404, 405)


def test_les_en_tetes_de_surete_sont_poses():
    with TestClient(app) as c:
        h = c.get("/").headers
        assert "script-src 'self'" in h["content-security-policy"]
        assert h["x-content-type-options"] == "nosniff"
        assert h["referrer-policy"] == "no-referrer"
        assert c.get("/fonts/cormorant-garamond.woff2").headers["content-type"] == "font/woff2"


def test_une_photo_de_journal_illisible_est_refusee():
    with TestClient(app) as c:
        pid = c.get("/api/plantes").json()[0]["id"]
        sid = c.post("/api/journal", json={"plante_id": pid, "type": "observation"}).json()["id"]
        r = c.post(f"/api/journal/{sid}/photo", files={"photo": ("p.jpg", b"pas une image")})
        assert r.status_code == 400
