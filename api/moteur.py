"""Le moteur de soins : intervalles, echeances, lumiere.

Fonctions pures, sans base ni reseau. Tout le jugement de l'app est ici,
et c'est le seul module couvert par des tests.

Principe : on ne stocke aucune tache a venir. On stocke ce qui a ete FAIT
(table `soin`), et l'echeance se recalcule a la volee. Changer un intervalle
ne demande donc aucune migration, et un serveur eteint trois jours ne cree ni
doublon ni tache fantome.
"""

from __future__ import annotations

import math
from datetime import date, timedelta
from itertools import pairwise
from statistics import median

TYPES = ["arrosage", "fertilisation", "rotation", "nettoyage", "rempotage"]

# `observation` se journalise mais ne se planifie jamais : il sert a noter une
# mesure ou une remarque sans pretendre qu'un soin a ete rendu. Il est donc
# absent de TYPES, que le moteur d'echeances parcourt.
TYPES_JOURNAL = [*TYPES, "observation", "verification"]

LABELS = {
    "arrosage": "Arroser",
    "fertilisation": "Fertiliser",
    "rotation": "Tourner",
    "nettoyage": "Nettoyer les feuilles",
    "rempotage": "Rempoter",
    "observation": "Observation",
    # Doigt dans la terre, encore humide : on note le coup d'oeil sans
    # pretendre avoir arrose. Repousse le prochain rappel, rien d'autre.
    "verification": "Vérifié, pas encore sec",
}

# Soins presents par defaut sur toute espece, sauf si listee dans `sans:`.
DEFAUTS = {
    "rotation": {"base_jours": 14},
    "nettoyage": {"base_jours": 30},
}

# Mois ou l'on fertilise, sauf override par espece.
SAISON_ENGRAIS = [3, 4, 5, 6, 7, 8, 9]

# Condition de reference des `base_jours` du seed.
POT_REFERENCE_CM = 18.0

MATIERES = {
    "terre_cuite": (0.80, "terre cuite"),
    "plastique": (1.00, "plastique"),
    "ceramique": (1.05, "ceramique vernissee"),
    "metal": (1.00, "metal"),
    "suspendu": (0.85, "suspendu"),
}

LUMIERES = {
    "forte": (0.85, "forte lumiere"),
    "vive_indirecte": (0.95, "lumiere vive"),
    "moyenne": (1.00, "lumiere moyenne"),
    "faible": (1.25, "faible lumiere"),
}

LUMIERE_LABELS = {
    "forte": "Forte (soleil direct)",
    "vive_indirecte": "Vive indirecte",
    "moyenne": "Moyenne",
    "faible": "Faible",
}


# ── Saison ────────────────────────────────────────────────────────────

def saison(jour: date) -> str:
    """Trois regimes, pas quatre : ce qui compte est la vitesse de sechage."""
    if jour.month in (11, 12, 1, 2):
        return "hiver"
    if jour.month in (3, 10):
        return "mi-saison"
    return "ete"


def facteur_saison(jour: date, hiver_facteur: float) -> tuple[float, str]:
    s = saison(jour)
    if s == "hiver":
        return hiver_facteur, "hiver"
    if s == "mi-saison":
        return 1 + (hiver_facteur - 1) / 2, "mi-saison"
    return 1.0, "ete"


# ── Pot ───────────────────────────────────────────────────────────────

def facteur_pot(diametre_cm: float | None, matiere: str | None,
                drainage: bool) -> list[tuple[float, str]]:
    """Retourne la liste des facteurs lies au contenant, avec leur libelle.

    Un grand pot seche plus lentement (plus de volume par unite de surface),
    la terre cuite plus vite (elle transpire), un pot sans trou garde l'eau.
    """
    out: list[tuple[float, str]] = []

    if diametre_cm and diametre_cm > 0:
        f = (diametre_cm / POT_REFERENCE_CM) ** 0.6
        f = max(0.75, min(1.5, f))
        if abs(f - 1) > 0.02:
            out.append((f, f"pot {diametre_cm:g} cm"))

    if matiere in MATIERES:
        f, libelle = MATIERES[matiere]
        if abs(f - 1) > 0.02:
            out.append((f, libelle))

    if not drainage:
        out.append((1.15, "sans drainage"))

    return out


def volume_arrosage_ml(diametre_cm: float | None, ratio: float) -> int | None:
    """Volume d'eau conseille, arrondi a 50 ml. Approximation deliberee :
    volume du pot en litres ~ 0,0005 x diametre_cm^3 (hauteur ~ 0,85 x diametre)."""
    if not diametre_cm or not ratio:
        return None
    litres = 0.0005 * diametre_cm**3
    ml = litres * ratio * 1000
    return max(50, int(round(ml / 50) * 50))


# ── Lumiere ───────────────────────────────────────────────────────────

_ORIENTATIONS = {
    "sud": 4.0, "sud-ouest": 3.5, "sud-est": 3.5,
    "ouest": 3.0, "est": 3.0,
    "nord-ouest": 2.3, "nord-est": 2.3, "nord": 2.0,
}


def categorie_lumiere(orientation: str | None, distance_m: float | None,
                      voilage: bool = False, lux: int | None = None) -> str:
    """Categorie de lumiere d'un emplacement.

    Une mesure au luxmetre, si elle existe, ecrase toujours l'estimation :
    une mesure vaut mieux qu'un modele.
    """
    if lux is not None:
        if lux >= 10000:
            return "forte"
        if lux >= 2000:
            return "vive_indirecte"
        if lux >= 500:
            return "moyenne"
        return "faible"

    score = _ORIENTATIONS.get((orientation or "").lower(), 2.5)

    d = distance_m if distance_m is not None else 1.0
    if d <= 0.5:
        score -= 0.0
    elif d <= 1.5:
        score -= 0.4
    elif d <= 3.0:
        score -= 1.0
    else:
        score -= 2.0

    if voilage:
        score -= 0.5

    if score >= 3.5:
        return "forte"
    if score >= 2.5:
        return "vive_indirecte"
    if score >= 1.5:
        return "moyenne"
    return "faible"


# ── Intervalles ───────────────────────────────────────────────────────

def _fmt(x: float) -> str:
    return f"{x:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def intervalle(type_soin: str, fiche: dict, plante: dict, categorie_lum: str | None,
               jour: date) -> tuple[int | None, list[dict]]:
    """Intervalle en jours pour un soin, et le detail du calcul.

    Le detail n'est pas cosmetique : c'est ce qui permet de contester un
    chiffre plutot que de le subir, donc de garder l'app plus de trois
    semaines. Il ne liste que les facteurs qui changent quelque chose.
    """
    conf = _config_soin(type_soin, fiche)
    if conf is None:
        return None, []

    if type_soin == "rempotage":
        mois = conf.get("base_mois", 24)
        return int(round(mois * 30.44)), [{"libelle": "base espece", "valeur": f"{mois} mois"}]

    base = conf.get("base_jours")
    if not base:
        return None, []

    calcul = [{"libelle": "base espece", "valeur": f"{base} j"}]

    # Seul l'arrosage est corrige : fertiliser ou tourner ne depend pas du pot.
    if type_soin != "arrosage":
        return int(base), calcul

    total = float(base)

    f, libelle = facteur_saison(jour, conf.get("hiver_facteur", 1.5))
    if abs(f - 1) > 0.02:
        total *= f
        calcul.append({"libelle": libelle, "valeur": f"×{_fmt(f)}"})

    for f, libelle in facteur_pot(plante.get("pot_diametre_cm"), plante.get("pot_matiere"),
                                 bool(plante.get("pot_drainage", True))):
        total *= f
        calcul.append({"libelle": libelle, "valeur": f"×{_fmt(f)}"})

    if categorie_lum in LUMIERES:
        f, libelle = LUMIERES[categorie_lum]
        if abs(f - 1) > 0.02:
            total *= f
            calcul.append({"libelle": libelle, "valeur": f"×{_fmt(f)}"})

    coef = float(plante.get("coef_perso") or 1.0)
    if abs(coef - 1) > 0.02:
        total *= coef
        calcul.append({"libelle": "ajustement perso", "valeur": f"x{_fmt(coef)}"})

    jours = int(round(total))
    borne_min, borne_max = conf.get("min_jours", 1), conf.get("max_jours", 365)
    if jours < borne_min:
        jours = borne_min
        calcul.append({"libelle": "plancher espece", "valeur": f"{borne_min} j"})
    elif jours > borne_max:
        jours = borne_max
        calcul.append({"libelle": "plafond espece", "valeur": f"{borne_max} j"})

    return jours, calcul


def _config_soin(type_soin: str, fiche: dict) -> dict | None:
    """La config d'un soin pour une espece, ou None si l'espece ne le demande pas."""
    if type_soin in (fiche.get("sans") or []):
        return None
    conf = fiche.get(type_soin)
    if conf is None:
        conf = DEFAUTS.get(type_soin)
    return dict(conf) if conf else None


# ── Le rythme reel ───────────────────────────────────────────────────

# Sous ce nombre d'ecarts, une mediane est une anecdote : on garde le modele.
ECARTS_MIN = 3

# Un rappel n'est pas un ordre. Passe l'intervalle, la plante merite un coup
# d'oeil (doigt dans la terre) ; passe `FACTEUR_OUBLI` fois l'intervalle, elle
# a probablement ete oubliee, et c'est le seul etat qui notifie.
FACTEUR_OUBLI = 1.5


def rythme_appris(dates: list[date], jour: date, estimation: int,
                  borne_min: int = 1, borne_max: int = 365) -> tuple[int, int] | None:
    """Intervalle median entre les vrais arrosages, et le nombre d'ecarts retenus.

    Le modele du pot et de la lumiere donne un ordre de grandeur ; le doigt
    dans la terre donne la verite. Des que l'historique suffit, c'est lui
    qui decide. Deux filtres :
    - un ecart de moins de 2 jours est un double enregistrement, pas un rythme ;
    - un ecart de plus de 4x l'estimation est une periode d'abandon de l'app
      (ou des vacances), pas un rythme non plus.
    Les ecarts de la saison en cours passent en priorite : un rythme d'ete
    applique en hiver ferait arroser deux fois trop.
    """
    ds = sorted(set(dates))
    ecarts = [((b - a).days, saison(a)) for a, b in pairwise(ds)]
    ecarts = [(n, s) for n, s in ecarts if 2 <= n <= 4 * max(estimation, 1)]
    meme_saison = [n for n, s in ecarts if s == saison(jour)]
    retenus = meme_saison if len(meme_saison) >= ECARTS_MIN else [n for n, _ in ecarts]
    if len(retenus) < ECARTS_MIN:
        return None
    jours = int(round(median(retenus)))
    return max(borne_min, min(2 * borne_max, jours)), len(retenus)


def echeance(type_soin: str, fiche: dict, plante: dict, categorie_lum: str | None,
             dernier: date | None, jour: date, historique: list[date] | None = None,
             verifie_le: date | None = None) -> dict | None:
    """Prochaine echeance d'un soin, ou None si le soin ne s'applique pas.

    Sans historique, seul l'ARROSAGE est du immediatement : une plante dont
    on ignore le dernier arrosage merite un coup d'oeil. Les autres soins
    partent d'aujourd'hui + intervalle — sinon l'ajout d'une plante ferait
    tomber cinq taches le jour meme, et le premier digest serait deja du bruit.

    Pour l'arrosage, `etat` vaut `ok`, `a_verifier` ou `oublie` : ce n'est pas
    « arrose aujourd'hui », c'est « ca fait un moment, regarde ». `historique`
    (toutes les dates d'arrosage) permet d'apprendre le vrai rythme ;
    `verifie_le` (dernier « pas encore sec ») repousse le rappel.
    """
    jours, calcul = intervalle(type_soin, fiche, plante, categorie_lum, jour)
    if jours is None:
        return None

    if type_soin == "fertilisation":
        conf = _config_soin(type_soin, fiche) or {}
        if jour.month not in (conf.get("saison") or SAISON_ENGRAIS):
            return None  # a l'arret : on ne fertilise pas une plante au repos

    source = "estime"
    if type_soin == "arrosage" and historique:
        conf = _config_soin(type_soin, fiche) or {}
        appris = rythme_appris(historique, jour, jours,
                               conf.get("min_jours", 1), conf.get("max_jours", 365))
        if appris:
            estimation = jours
            jours, n = appris
            source = "appris"
            calcul = [{"libelle": f"ton rythme ({n} arrosages)", "valeur": f"{jours} j"},
                      {"libelle": "estimation du modele", "valeur": f"{estimation} j"}]

    if dernier:
        due = dernier + timedelta(days=jours)
    elif type_soin == "arrosage":
        due = jour
    else:
        due = jour + timedelta(days=jours)

    out = {
        "type": type_soin,
        "type_label": LABELS[type_soin],
        "intervalle_jours": jours,
        "calcul": calcul,
        "source": source,
        "dernier_le": dernier.isoformat() if dernier else None,
    }

    if type_soin == "arrosage":
        oubli = (dernier + timedelta(days=math.ceil(jours * FACTEUR_OUBLI))
                 if dernier else jour)
        # Un « pas encore sec » posterieur au dernier arrosage decale les deux
        # seuils : la terre a parle, le calendrier s'incline.
        if verifie_le and (dernier is None or verifie_le >= dernier):
            due = max(due, verifie_le + timedelta(days=max(2, round(jours * 0.3))))
            oubli = max(oubli, verifie_le + timedelta(days=max(3, round(jours * 0.6))))
            out["verifie_le"] = verifie_le.isoformat()
        etat = "oublie" if jour >= oubli and dernier else (
            "a_verifier" if jour >= due else "ok")
        out["etat"] = etat
        out["oublie_le"] = oubli.isoformat()
        out["jours_depuis"] = (jour - dernier).days if dernier else None

    retard = (jour - due).days
    out.update({
        "due_le": due.isoformat(),
        "dans_jours": max(0, (due - jour).days),
        "retard_jours": max(0, retard),
        "du": retard >= 0,
    })
    return out
