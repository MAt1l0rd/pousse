"""Pousse — API et service des fichiers statiques.

Un seul conteneur : uvicorn sert l'API sous /api et la PWA a la racine.
Sans authentification : a garder sur un reseau prive (voir compose.yml).
"""

from __future__ import annotations

import asyncio
import json
import logging
import mimetypes
import os
import re
import time
import unicodedata
from collections import deque
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qs
from zoneinfo import ZoneInfo

from fastapi import Body, Depends, FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware

from . import db, ia, moteur, ntfy, portrait

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("pousse")

TZ = ZoneInfo(os.environ.get("POUSSE_TZ", "America/Toronto"))
DIGEST_HEURE = int(os.environ.get("POUSSE_DIGEST_HEURE", "9"))
WEB = Path(__file__).resolve().parent.parent / "web"
PHOTOS = WEB / "photos"
# Les photos du journal vivent dans le VOLUME, pas dans l'image Docker : elles
# sont creees apres le build, doivent survivre a un rebuild, et c'est ce qui
# les fait entrer dans la meme sauvegarde que la base.
JOURNAL_PHOTOS = db.DB_PATH.parent / "journal"
# Portraits detoures : dans le volume, comme le journal (donc sauvegardes avec lui).
PORTRAITS = db.DB_PATH.parent / "portraits"
# Les photos des plantes d'exemple : dans web/, donc visibles aussi dans la demo.
EXEMPLES = "exemples/"
# Une plante oubliee n'est renotifiee qu'apres ce delai : un rappel repete
# chaque matin finit ignore, comme l'ancien digest.
RAPPEL_PAUSE_JOURS = 4
TAILLE_MAX_PHOTO = 15 * 1024 * 1024
LARGEUR_PHOTO = 1200
# Lu par morceaux : une photo de 300 Mo n'entre jamais entiere en memoire
# dans un conteneur limite a 256 Mo.
MORCEAU = 1024 * 1024

# Garde-fou des appels a l'IA : un bouton martele ou un script qui boucle ne
# doit pas vider le quota (ni la facture) en une soiree.
IA_PAR_HEURE = 30
_appels_ia: deque[float] = deque()

# Bornes de tout corps JSON recu : ce que l'interface envoie tient tres loin
# en dessous, le reste est une erreur ou un abus.
CORPS_CLES_MAX = 40
TEXTE_MAX = 4000
# La fiche d'IA imbrique son dessin : fiche > dessin > feuilles > [ ] > champs.
PROFONDEUR_MAX = 8

# Python ne connait pas toujours woff2 : sans ca la fonte part sans type.
mimetypes.add_type("font/woff2", ".woff2")

# ⚠️ La casse de l'extension est comparee en minuscules : macOS a un systeme de
# fichiers INSENSIBLE a la casse, Linux non. Un `fittonia.JPG` sorti de l'iPhone
# se trouve donc tres bien sur le Mac et disparait en silence sur le Pi.
EXTENSIONS = {"jpg", "jpeg", "png", "webp", "heic"}


def _photo(cle: str) -> str | None:
    """URL de la photo d'une plante, ou None.

    Convention plutot que configuration : le fichier s'appelle comme la cle de
    la plante (`fittonia.jpg`). Rien a declarer dans seed.yaml, il suffit de
    deposer le fichier. L'existence est verifiee ici pour qu'une photo absente
    donne une carte sans image, jamais une image cassee.
    """
    if not PHOTOS.is_dir():
        return None
    for f in sorted(PHOTOS.iterdir()):
        if f.is_file() and f.stem == cle and f.suffix.lower().lstrip(".") in EXTENSIONS:
            return f"/photos/{f.name}"
    return None


def aujourdhui() -> date:
    return datetime.now(TZ).date()


# ── Assemblage d'une plante ───────────────────────────────────────────

def _lumiere_besoin(fiche: dict) -> dict:
    """Le besoin de lumiere en donnees, pas en emoji.

    L'interface dessine des symboles : elle a besoin d'un niveau, pas d'une
    chaine a analyser. `lumiere_badge` reste renvoye pour compatibilite.
    """
    return {
        "niveau": fiche.get("lumiere_niveau"),      # 0 a 3
        "label": fiche.get("lumiere_label"),
        "ombre_ok": bool(fiche.get("lumiere_ombre_ok")),
        "restriction": fiche.get("lumiere_restriction"),
    }


def _lumiere(row) -> str | None:
    if not row["emplacement_cle"]:
        return None
    return moteur.categorie_lumiere(row["orientation"], row["distance_m"],
                                    bool(row["voilage"]), row["lux"])


def _commentaire(type_soin: str, fiche: dict, row) -> str | None:
    conf = fiche.get(type_soin) or moteur.DEFAUTS.get(type_soin) or {}
    txt = (conf.get("comment") or "").strip()
    if type_soin == "arrosage":
        ml = moteur.volume_arrosage_ml(row["pot_diametre_cm"], conf.get("volume_ratio", 0.25))
        if ml:
            txt = f"Environ {ml} ml. {txt}".strip()
    return txt or None


def _soins(row, jour: date, derniers: dict, dates: dict | None = None) -> list[dict]:
    fiche = db.especes().get(row["espece"]) or {}
    plante = {"pot_diametre_cm": row["pot_diametre_cm"], "pot_matiere": row["pot_matiere"],
              "pot_drainage": row["pot_drainage"], "coef_perso": row["coef_perso"]}
    lum = _lumiere(row)

    out = []
    for type_soin in moteur.TYPES:
        e = moteur.echeance(type_soin, fiche, plante, lum,
                            derniers.get((row["cle"], type_soin)), jour,
                            historique=(dates or {}).get(row["cle"]),
                            verifie_le=derniers.get((row["cle"], "verification")))
        if e:
            e["comment"] = _commentaire(type_soin, fiche, row)
            out.append(e)
    return out


def _items_du_jour(con, jour: date) -> list[dict]:
    derniers = db.derniers_soins(con)
    dates = db.dates_arrosage(con)
    items = []
    for row in db.plantes(con):
        for s in _soins(row, jour, derniers, dates):
            if not s["du"]:
                continue
            items.append({
                "id": f"{row['id']}:{s['type']}",
                "plante_id": row["id"], "plante": row["nom"],
                "photo": _photo(row["cle"]),
                "espece": (db.especes().get(row["espece"]) or {})
                          .get("nom_latin", row["espece"]),
                "piece": row["piece"] or "Sans piece",
                "type": s["type"], "type_label": s["type_label"],
                "due_le": s["due_le"], "retard_jours": s["retard_jours"],
                "etat": s.get("etat"), "jours_depuis": s.get("jours_depuis"),
                "comment": s["comment"],
            })
    # Le plus en retard d'abord : c'est l'ordre dans lequel on veut agir.
    items.sort(key=lambda i: (-i["retard_jours"], i["plante"]))
    return items


# ── Forme d'une entree de journal ─────────────────────────────────────

def _entree_journal(r, photos: dict[int, list[str]] | None = None) -> dict:
    """La forme attendue par l'interface. `mesures` vaut null quand il n'y a
    rien a montrer : c'est le cas courant, pas l'exception."""
    mesures = None
    if r["hauteur_cm"] is not None or r["nouvelles_feuilles"] is not None:
        mesures = {"hauteur_cm": r["hauteur_cm"], "feuilles": r["nouvelles_feuilles"]}
    fichiers = (photos or {}).get(r["id"], [])
    return {
        "id": r["id"], "plante_id": r["plante_id"], "plante": r["plante"],
        "type": r["type"], "type_label": moteur.LABELS.get(r["type"], r["type"]),
        "date": r["date"], "note": r["note"],
        "symptomes": json.loads(r["symptomes"]) if r["symptomes"] else [],
        "mesures": mesures,
        "photos": [f"/journal-photos/{f}" for f in fichiers],
    }


def _valider_symptomes(valeur) -> list[str] | None:
    """Vocabulaire ferme : une faute de frappe cote interface doit se voir
    tout de suite, pas produire un symptome fantome jamais recherche."""
    if valeur is None:
        return None
    if not isinstance(valeur, list) or any(x not in db.SYMPTOMES for x in valeur):
        raise HTTPException(400, f"symptomes attendus parmi {db.SYMPTOMES}")
    return valeur


def _mesures(payload: dict) -> tuple[float | None, int | None]:
    """L'interface envoie `mesures: {hauteur_cm, feuilles}` ; la base stocke
    deux colonnes plates."""
    m = payload.get("mesures") or {}
    if not isinstance(m, dict):
        raise HTTPException(400, "mesures attendues sous forme d'objet")
    return m.get("hauteur_cm"), m.get("feuilles")


# ── Digest quotidien ──────────────────────────────────────────────────

async def boucle_digest() -> None:
    """Tick toutes les 15 min. Envoie au plus une notification par jour, et
    seulement s'il y a quelque chose a faire : le bruit est l'ennemi de l'alerte."""
    while True:
        try:
            maintenant = datetime.now(TZ)
            jour = maintenant.date()
            if maintenant.hour >= DIGEST_HEURE:
                con = db.connexion()
                deja = con.execute("SELECT 1 FROM digest WHERE date=?",
                                   (jour.isoformat(),)).fetchone()
                if not deja:
                    items = _a_rappeler(con, jour)
                    if items:
                        titre, message = _texte_rappel(items)
                        if await ntfy.publier(titre, message):
                            con.execute("INSERT INTO digest (date, envoye_a, nb) VALUES (?,?,?)",
                                        (jour.isoformat(), maintenant.isoformat(), len(items)))
                            db.noter_rappels(con, [i["cle"] for i in items], jour)
                            log.info("rappel envoye : %d plantes", len(items))
                con.close()
        except Exception:
            log.exception("boucle digest")
        await asyncio.sleep(900)


def _a_rappeler(con, jour: date) -> list[dict]:
    """Les plantes a moi dont l'arrosage est `oublie`, hors celles deja
    rappelees ces derniers jours. Rien d'autre ne notifie : tourner, nettoyer
    ou fertiliser se voient dans l'app, ils ne meritent pas le telephone."""
    deja = db.rappels_recents(con, jour - timedelta(days=RAPPEL_PAUSE_JOURS - 1))
    out = []
    for i in _items_du_jour(con, jour):
        row = db.plante(con, i["plante_id"])
        if i["type"] == "arrosage" and i["etat"] == "oublie" and row["cle"] not in deja:
            out.append({**i, "cle": row["cle"]})
    return out


def _texte_rappel(items: list[dict]) -> tuple[str, str]:
    """Un rappel, pas un ordre : on dit depuis quand, on laisse le doigt juger."""
    def ligne(i):
        n = i.get("jours_depuis")
        return f"{i['plante']} — {n} j sans arrosage" if n is not None else i["plante"]

    if len(items) == 1:
        i = items[0]
        return (f"Ça fait un moment pour {i['plante']}",
                f"{ligne(i)}. Un doigt dans la terre pour voir ?")
    titre = f"{len(items)} plantes pas arrosées depuis un moment"
    return titre, "\n".join(ligne(i) for i in items) + "\nUn doigt dans la terre pour voir ?"


# ── Bornes des entrees ────────────────────────────────────────────────

def _borne(valeur, profondeur: int = 0):
    if profondeur > PROFONDEUR_MAX:
        raise HTTPException(400, "corps trop imbrique")
    if isinstance(valeur, str) and len(valeur) > TEXTE_MAX:
        raise HTTPException(400, "texte trop long")
    if isinstance(valeur, dict):
        if len(valeur) > CORPS_CLES_MAX:
            raise HTTPException(400, "trop de champs")
        for v in valeur.values():
            _borne(v, profondeur + 1)
    if isinstance(valeur, list):
        if len(valeur) > CORPS_CLES_MAX:
            raise HTTPException(400, "liste trop longue")
        for v in valeur:
            _borne(v, profondeur + 1)
    return valeur


def corps_borne(payload: dict = Body(...)) -> dict:
    """Le corps JSON d'une route d'ecriture, borne en taille et en profondeur.

    Chaque route valide ensuite ses propres champs : ici on refuse seulement
    ce qu'aucune interface honnete n'enverrait.
    """
    return _borne(payload)


def _entier(valeur, nom: str) -> int:
    try:
        return int(valeur)
    except (TypeError, ValueError):
        raise HTTPException(400, f"{nom} doit etre un entier") from None


async def _lire_borne(fichier: UploadFile) -> bytes:
    morceaux, total = [], 0
    while morceau := await fichier.read(MORCEAU):
        total += len(morceau)
        if total > TAILLE_MAX_PHOTO:
            raise HTTPException(413, "photo trop lourde")
        morceaux.append(morceau)
    return b"".join(morceaux)


def _quota_ia() -> None:
    maintenant = time.monotonic()
    while _appels_ia and maintenant - _appels_ia[0] > 3600:
        _appels_ia.popleft()
    if len(_appels_ia) >= IA_PAR_HEURE:
        raise HTTPException(429, "trop d'analyses cette heure-ci, reessaie plus tard")
    _appels_ia.append(maintenant)


def _ia_en_echec(exc: Exception) -> HTTPException:
    # Le detail du service (modele, quota, message brut) reste dans les journaux.
    log.warning("appel d'IA en echec : %s", exc)
    return HTTPException(502, "le service d'analyse n'a pas repondu, reessaie dans un moment")


# ── Application ───────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    rapport = db.init()
    log.info("seed charge : %s", rapport)
    if rapport["inconnues"]:
        log.warning("plantes ignorees (espece inconnue) : %s", rapport["inconnues"])
    tache = asyncio.create_task(boucle_digest())
    # En tache de fond : le service repond tout de suite, avec les PNG le temps
    # que les WebP manquants soient prets (une seconde par portrait sur le Pi).
    rattrapage = asyncio.create_task(asyncio.to_thread(_rattraper_derives))
    yield
    tache.cancel()
    rattrapage.cancel()


app = FastAPI(title="Pousse", lifespan=lifespan)


class GzipTexte:
    """Compresse le texte seulement : regzipper un WebP use le serveur pour rien."""

    TEXTE = (".js", ".css", ".html", ".svg", ".webmanifest", "/")

    def __init__(self, suite):
        self.suite = suite
        self.gzip = GZipMiddleware(suite, minimum_size=800)

    async def __call__(self, scope, receive, send):
        chemin = scope.get("path", "") if scope["type"] == "http" else ""
        texte = chemin.startswith("/api/") or chemin.endswith(self.TEXTE)
        cible = self.gzip if texte else self.suite
        await cible(scope, receive, send)


class EntetesSurete:
    """En-tetes de defense, sur toutes les reponses.

    La CSP n'autorise que nos propres fichiers : un nom de plante ou un texte
    d'IA qui echapperait un jour a `esc()` ne pourrait charger aucun script.
    `unsafe-inline` reste sur les styles seulement (attributs style poses par
    le mouvement).
    """

    CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
           "img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; "
           "manifest-src 'self'; object-src 'none'; base-uri 'self'; "
           "form-action 'self'; frame-ancestors 'none'")
    ENTETES = [
        (b"content-security-policy", CSP.encode()),
        (b"x-content-type-options", b"nosniff"),
        (b"referrer-policy", b"no-referrer"),
        (b"x-frame-options", b"DENY"),
    ]

    def __init__(self, suite):
        self.suite = suite

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.suite(scope, receive, send)

        async def envoyer(message):
            if message["type"] == "http.response.start":
                message.setdefault("headers", [])
                message["headers"] = list(message["headers"]) + self.ENTETES
            await send(message)

        await self.suite(scope, receive, envoyer)


app.add_middleware(GzipTexte)
app.add_middleware(EntetesSurete)


@app.get("/api/health")
def health():
    con = db.connexion()
    n = len(db.plantes(con))
    items = _items_du_jour(con, aujourdhui())
    con.close()
    return {"ok": True, "plantes": n, "dus": len(items)}


@app.get("/api/today")
def today():
    jour = aujourdhui()
    con = db.connexion()
    items = _items_du_jour(con, jour)
    con.close()
    return {"date": jour.isoformat(), "saison": moteur.saison(jour), "items": items}


def _portrait(row, suffixe: str = "webp") -> str | None:
    """L'URL du derive s'il est pret, sinon celle du PNG maitre."""
    p = row["portrait"] if "portrait" in row.keys() else None
    if not p:
        return None
    if p.startswith(EXEMPLES):  # livre avec le depot, servi depuis web/
        return "/" + p.removesuffix("webp") + suffixe
    derive = f"{Path(p).stem}.{suffixe}"
    return f"/portraits/{derive}" if (PORTRAITS / derive).is_file() else f"/portraits/{p}"


def _poser_derives(nom: str) -> None:
    for suffixe, contenu in portrait.derives((PORTRAITS / nom).read_bytes()).items():
        # Ecrit a cote puis renomme : `_portrait` ne doit jamais voir un fichier a moitie ecrit.
        temporaire = PORTRAITS / f"{Path(nom).stem}.{suffixe}.tmp"
        temporaire.write_bytes(contenu)
        temporaire.replace(PORTRAITS / f"{Path(nom).stem}.{suffixe}")


def _rattraper_derives() -> None:
    """Les portraits d'avant les WebP : tout se recalcule depuis les PNG, sans geste."""
    for png in sorted(PORTRAITS.glob("*.png")):
        attendus = (f"{png.stem}.webp", f"{png.stem}.carte.webp")
        if all((PORTRAITS / nom).is_file() for nom in attendus):
            continue
        try:
            _poser_derives(png.name)
        except Exception:
            log.exception("derives impossibles pour %s", png.name)


@app.get("/api/plantes")
def liste_plantes(vue: str = "moi"):
    """`vue` : `moi` (defaut), `colocs` ou `archivees`."""
    if vue not in db.VUES:
        raise HTTPException(400, f"vue attendue parmi {list(db.VUES)}")
    jour = aujourdhui()
    con = db.connexion()
    derniers = db.derniers_soins(con)
    dates = db.dates_arrosage(con)
    out = []
    for row in db.plantes(con, vue):
        soins = _soins(row, jour, derniers, dates)
        prochain = min(soins, key=lambda s: s["due_le"]) if soins else None
        fiche = db.especes().get(row["espece"]) or {}
        out.append({
            "id": row["id"], "cle": row["cle"], "nom": row["nom"],
            "photo": _photo(row["cle"]),
            "portrait": _portrait(row),
            "portrait_carte": _portrait(row, "carte.webp"),
            "responsable": row["responsable"] or "moi",
            "archivee_le": row["archivee_le"],
            "espece": fiche.get("nom_latin", row["espece"]),
            "piece": row["piece"] or "Sans piece",
            "emplacement": row["emplacement_nom"],
            "lumiere_badge": fiche.get("lumiere_badge"),
            "lumiere_besoin": _lumiere_besoin(fiche),
            # Silhouette de repli pour une espece sans dessin a la main.
            "dessin": fiche.get("dessin_proche"),
            "dessin_parametres": _dessin(fiche, row),
            "prochain": None if not prochain else {
                "type": prochain["type"], "type_label": prochain["type_label"],
                "due_le": prochain["due_le"], "dans_jours": prochain["dans_jours"],
                "retard_jours": prochain["retard_jours"],
                "etat": prochain.get("etat"),
                "jours_depuis": prochain.get("jours_depuis"),
                # `du` pilote l'etat visuel de la carte d'accueil. Sans lui,
                # aucune carte ne s'affiche comme a faire, et rien ne le dit.
                "du": prochain["du"],
            },
        })
    con.close()
    return out


@app.get("/api/plantes/{plante_id}")
def fiche_plante(plante_id: int):
    jour = aujourdhui()
    con = db.connexion()
    row = db.plante(con, plante_id)
    if row is None:
        con.close()
        raise HTTPException(404, "plante inconnue")

    fiche = db.especes().get(row["espece"]) or {}
    derniers = db.derniers_soins(con)
    soins = _soins(row, jour, derniers, db.dates_arrosage(con))
    entrees = db.journal(con, row["cle"], limite=200)
    photos = db.photos_par_soin(con, [e["id"] for e in entrees])
    journal = [_entree_journal(e, photos) for e in entrees]
    con.close()

    matiere = moteur.MATIERES.get(row["pot_matiere"] or "", (None, row["pot_matiere"]))[1]
    pot = " ".join(x for x in [
        (matiere or "").capitalize() or None,
        f"{row['pot_diametre_cm']:g} cm" if row["pot_diametre_cm"] else None,
    ] if x)
    lum = _lumiere(row)

    return {
        "id": row["id"], "cle": row["cle"], "nom": row["nom"],
        "photo": _photo(row["cle"]),
        "portrait": _portrait(row),
        "portrait_carte": _portrait(row, "carte.webp"),
        "responsable": row["responsable"] or "moi",
        "archivee_le": row["archivee_le"],
        # Valeurs brutes pour le formulaire de modification.
        "edition": {"nom": row["nom"], "espece": row["espece"],
                    "pot_diametre_cm": row["pot_diametre_cm"],
                    "pot_matiere": row["pot_matiere"],
                    "pot_drainage": bool(row["pot_drainage"]),
                    "notes": row["notes"], "responsable": row["responsable"] or "moi"},
        "espece": fiche.get("nom_latin", row["espece"]),
        "nom_fr": fiche.get("nom_fr"),
        "piece": row["piece"] or "Sans piece",
        "emplacement": row["emplacement_nom"],
        "emplacement_lumiere": moteur.LUMIERE_LABELS.get(lum) if lum else None,
        "pot": pot or None,
        # Badge compact (emoji) d'un cote, prose de l'autre : l'interface
        # choisit d'afficher l'un, l'autre, ou les deux.
        "lumiere_badge": fiche.get("lumiere_badge"),
        "lumiere_besoin": _lumiere_besoin(fiche),
        "dessin": fiche.get("dessin_proche"),
        "dessin_parametres": _dessin(fiche, row),
        "lumiere_texte": (fiche.get("lumiere_texte") or "").strip() or None,
        "arrosage_comment": _commentaire("arrosage", fiche, row),
        "toxique_animaux": fiche.get("toxique_animaux"),
        "notes": row["notes"],
        "soins": soins,
        "journal": journal,
    }


def _date_ou_aujourdhui(valeur) -> date:
    """Une date fournie par le client, ou aujourd'hui. Jamais dans le futur :
    on journalise ce qui a ete fait, pas ce qu'on prevoit de faire."""
    if not valeur:
        return aujourdhui()
    try:
        d = date.fromisoformat(str(valeur))
    except ValueError as exc:
        raise HTTPException(400, "date attendue au format AAAA-MM-JJ") from exc
    if d > aujourdhui():
        raise HTTPException(400, "date dans le futur")
    return d


@app.post("/api/soin")
def marquer_soin(payload: dict = Depends(corps_borne)):
    """Journalise un soin. Seuls `plante_id` et `type` sont requis ; la date,
    la note et les mesures sont facultatives. Retourne l'id cree, dont
    l'interface a besoin pour y attacher une photo ensuite."""
    type_soin = payload.get("type")
    if type_soin not in moteur.TYPES_JOURNAL:
        raise HTTPException(400, "type de soin inconnu")

    con = db.connexion()
    try:
        row = db.plante(con, _entier(payload.get("plante_id") or 0, "plante_id"))
        if row is None:
            raise HTTPException(404, "plante inconnue")
        soin_id = db.enregistrer_soin(
            con, row["cle"], type_soin, _date_ou_aujourdhui(payload.get("date")),
            note=payload.get("note") or None,
            hauteur_cm=payload.get("hauteur_cm"),
            nouvelles_feuilles=payload.get("nouvelles_feuilles"),
        )
    finally:
        con.close()
    return {"ok": True, "id": soin_id}


@app.post("/api/journal")
def journal_ajouter(payload: dict = Depends(corps_borne)):
    """Ajoute une entree de journal et RENVOIE L'ENTREE CREEE.

    L'interface enchaine aussitot avec l'envoi d'une photo, qui a besoin de
    l'`id` : renvoyer `{"ok": true}` seul casserait ce parcours.
    """
    type_soin = payload.get("type")
    if type_soin not in moteur.TYPES_JOURNAL:
        raise HTTPException(400, "type de soin inconnu")
    symptomes = _valider_symptomes(payload.get("symptomes"))
    hauteur, feuilles = _mesures(payload)

    con = db.connexion()
    try:
        row = db.plante(con, _entier(payload.get("plante_id") or 0, "plante_id"))
        if row is None:
            raise HTTPException(404, "plante inconnue")
        soin_id = db.enregistrer_soin(
            con, row["cle"], type_soin, _date_ou_aujourdhui(payload.get("date")),
            note=payload.get("note") or None, hauteur_cm=hauteur,
            nouvelles_feuilles=feuilles, symptomes=symptomes,
        )
        creee = db.soin_par_id(con, soin_id)
        entree = _entree_journal({**dict(creee), "plante": row["nom"],
                                  "plante_id": row["id"]})
    finally:
        con.close()
    return entree


@app.patch("/api/journal/{soin_id}")
def journal_corriger(soin_id: int, payload: dict = Depends(corps_borne)):
    """Corrige une entree : mauvaise date, faute de frappe, mesure oubliee."""
    champs = {k: payload[k] for k in ("note", "type") if k in payload}
    if "type" in champs and champs["type"] not in moteur.TYPES_JOURNAL:
        raise HTTPException(400, "type de soin inconnu")
    if "date" in payload:
        champs["date"] = _date_ou_aujourdhui(payload["date"]).isoformat()
    if "symptomes" in payload:
        sym = _valider_symptomes(payload["symptomes"])
        champs["symptomes"] = json.dumps(sym) if sym else None
    if "mesures" in payload:
        champs["hauteur_cm"], champs["nouvelles_feuilles"] = _mesures(payload)

    con = db.connexion()
    try:
        if db.soin_par_id(con, soin_id) is None:
            raise HTTPException(404, "entree inconnue")
        if not db.modifier_soin(con, soin_id, champs):
            raise HTTPException(400, "aucun champ modifiable fourni")
    finally:
        con.close()
    return {"ok": True}


@app.delete("/api/journal/{soin_id}")
def journal_supprimer(soin_id: int):
    con = db.connexion()
    try:
        if db.soin_par_id(con, soin_id) is None:
            raise HTTPException(404, "entree inconnue")
        for fichier in db.photos_par_soin(con, [soin_id]).get(soin_id, []):
            (JOURNAL_PHOTOS / fichier).unlink(missing_ok=True)
        db.supprimer_soin(con, soin_id)
    finally:
        con.close()
    return {"ok": True}


@app.post("/api/journal/{soin_id}/photo")
async def journal_photo(soin_id: int, photo: UploadFile = File(...)):
    """Attache une photo a une entree. Le champ multipart s'appelle `photo`.

    Redimensionnee a 1200 px : une photo d'iPhone fait 3 Mo, et un journal de
    plusieurs dizaines d'entrees deviendrait illisible au telephone.
    """
    contenu = await _lire_borne(photo)

    con = db.connexion()
    try:
        if db.soin_par_id(con, soin_id) is None:
            raise HTTPException(404, "entree inconnue")

        JOURNAL_PHOTOS.mkdir(parents=True, exist_ok=True)
        nom = f"{soin_id}-{db.compter_photos(con, soin_id) + 1}.jpg"
        chemin = JOURNAL_PHOTOS / nom
        try:
            import io

            from PIL import Image

            img = Image.open(io.BytesIO(contenu))
            img.thumbnail((LARGEUR_PHOTO, LARGEUR_PHOTO))
            img.convert("RGB").save(chemin, "JPEG", quality=82)
        except Exception as exc:
            # Ce que Pillow ne sait pas lire n'est pas une photo : le garder
            # tel quel servirait n'importe quel fichier sous /journal-photos.
            raise HTTPException(400, "image illisible") from exc

        db.ajouter_photo(con, soin_id, nom)
    finally:
        con.close()
    return {"ok": True, "photo": f"/journal-photos/{nom}"}


@app.get("/api/journal")
def journal_global(limite: int = Query(50, ge=1, le=500)):
    con = db.connexion()
    lignes = db.journal(con, limite=limite)
    photos = db.photos_par_soin(con, [r["id"] for r in lignes])
    con.close()
    return [_entree_journal(r, photos) for r in lignes]


@app.get("/api/plantes/{plante_id}/journal")
def journal_plante(plante_id: int, limite: int = Query(100, ge=1, le=500)):
    con = db.connexion()
    try:
        row = db.plante(con, plante_id)
        if row is None:
            raise HTTPException(404, "plante inconnue")
        lignes = db.journal(con, row["cle"], limite)
        photos = db.photos_par_soin(con, [r["id"] for r in lignes])
        entrees = [_entree_journal(r, photos) for r in lignes]
    finally:
        con.close()
    return entrees


@app.post("/api/soins/tout-fait")
def tout_fait():
    """Marque faits tous les soins dus aujourd'hui. Cible du bouton d'action
    de la notification ntfy.

    ⚠️ AUCUN corps de requete n'est attendu, et c'est deliberé : un bouton
    d'action ntfy envoie un POST SANS en-tete `Content-Type`. Avec un
    parametre `Body()`, FastAPI repond alors 422 — et cote telephone, rien
    ne se passe et rien ne s'affiche. Ne pas reintroduire de Body ici.

    Idempotente de fait : un second appel ne trouve plus rien de du.

    L'ARROSAGE n'en fait plus partie : « a verifier » veut dire « regarde »,
    pas « arrose ». Marquer tout arrose d'un coup fausserait le rythme appris.
    """
    jour = aujourdhui()
    con = db.connexion()
    items = [i for i in _items_du_jour(con, jour) if i["type"] != "arrosage"]
    for i in items:
        row = db.plante(con, i["plante_id"])
        if row:
            db.enregistrer_soin(con, row["cle"], i["type"], jour, "tout-fait")
    con.close()
    return {"ok": True, "faits": len(items)}


@app.get("/api/badges")
def badges():
    """Un resume court, pour un tableau de bord externe."""
    jour = aujourdhui()
    con = db.connexion()
    items = _items_du_jour(con, jour)
    plantes = db.plantes(con)
    derniers = db.derniers_soins(con)
    dates = db.dates_arrosage(con)

    prochain = None
    for row in plantes:
        for s in _soins(row, jour, derniers, dates):
            if s["du"]:
                continue
            if prochain is None or s["due_le"] < prochain["due_le"]:
                prochain = {"plante": row["nom"], "type_label": s["type_label"],
                            "due_le": s["due_le"], "dans_jours": s["dans_jours"]}
    con.close()

    return {
        "dus": len(items),
        "retard": sum(1 for i in items if i["retard_jours"] > 0),
        "oubliees": sum(1 for i in items if i.get("etat") == "oublie"),
        "plantes": len(plantes),
        "items": [{"plante": i["plante"], "type_label": i["type_label"],
                   "retard_jours": i["retard_jours"]} for i in items[:4]],
        "prochain": prochain,
    }


# ── Emplacements ──────────────────────────────────────────────────────

ORIENTATIONS = ["sud", "sud-ouest", "sud-est", "ouest", "est",
                "nord-ouest", "nord-est", "nord"]


def _slug(texte: str) -> str:
    """Cle stable, ASCII, minuscules, tirets — meme forme canonique que les
    cles ecrites a la main dans seed.yaml."""
    sans_accent = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode()
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", sans_accent.lower())).strip("-")


def _emplacement_sortie(r) -> dict:
    cat = moteur.categorie_lumiere(r["orientation"], r["distance_m"],
                                   bool(r["voilage"]), r["lux"])
    return {
        "cle": r["cle"], "nom": r["nom"], "piece": r["piece"],
        "orientation": r["orientation"], "distance_m": r["distance_m"],
        "voilage": bool(r["voilage"]), "lux": r["lux"],
        "lumiere": cat, "lumiere_label": moteur.LUMIERE_LABELS[cat],
        "nb_plantes": r["nb_plantes"] if "nb_plantes" in r.keys() else None,
    }


@app.get("/api/emplacements")
def liste_emplacements():
    con = db.connexion()
    out = [_emplacement_sortie(r) for r in db.emplacements(con)]
    con.close()
    return out


@app.post("/api/emplacements")
def creer_emplacement(payload: dict = Depends(corps_borne)):
    nom = (payload.get("nom") or "").strip()
    piece = (payload.get("piece") or "").strip()
    if not nom or not piece:
        raise HTTPException(400, "nom et piece sont requis")
    orientation = (payload.get("orientation") or "").strip().lower() or None
    if orientation and orientation not in ORIENTATIONS:
        raise HTTPException(400, f"orientation attendue parmi {ORIENTATIONS}")

    cle = _slug(f"{piece}-{nom}")
    con = db.connexion()
    try:
        if db.emplacement(con, cle):
            raise HTTPException(409, "un emplacement porte deja ce nom dans cette piece")
        db.creer_emplacement(con, cle, {
            "nom": nom, "piece": piece, "orientation": orientation,
            "distance_m": payload.get("distance_m"), "voilage": payload.get("voilage"),
            "lux": payload.get("lux"),
        })
        cree = _emplacement_sortie(db.emplacement(con, cle))
    finally:
        con.close()
    return cree


@app.patch("/api/emplacements/{cle}")
def corriger_emplacement(cle: str, payload: dict = Depends(corps_borne)):
    if "orientation" in payload and payload["orientation"] not in (*ORIENTATIONS, None):
        raise HTTPException(400, f"orientation attendue parmi {ORIENTATIONS}")
    con = db.connexion()
    try:
        if db.emplacement(con, cle) is None:
            raise HTTPException(404, "emplacement inconnu")
        if "voilage" in payload:
            payload["voilage"] = int(bool(payload["voilage"]))
        if not db.modifier_emplacement(con, cle, payload):
            raise HTTPException(400, "aucun champ modifiable fourni")
        mis_a_jour = _emplacement_sortie(db.emplacement(con, cle))
    finally:
        con.close()
    return mis_a_jour


@app.delete("/api/emplacements/{cle}")
def effacer_emplacement(cle: str):
    """Refuse tant que des plantes y vivent : supprimer en cascade les
    laisserait sans emplacement, donc avec une lumiere inconnue et des
    intervalles d'arrosage recalcules en silence."""
    con = db.connexion()
    try:
        if db.emplacement(con, cle) is None:
            raise HTTPException(404, "emplacement inconnu")
        restantes = [r["nom"] for r in db.plantes(con) if r["emplacement_cle"] == cle]
        if restantes:
            raise HTTPException(409, f"deplacer d'abord : {', '.join(restantes)}")
        db.supprimer_emplacement(con, cle)
    finally:
        con.close()
    return {"ok": True}


@app.put("/api/plantes/{plante_id}/emplacement")
def deplacer(plante_id: int, payload: dict = Depends(corps_borne)):
    """Deplace une plante. `emplacement: null` la laisse sans emplacement.

    Consequence voulue : la categorie de lumiere change, donc les intervalles
    d'arrosage aussi. Un deplacement n'est pas cosmetique.
    """
    cle = payload.get("emplacement")
    con = db.connexion()
    try:
        if db.plante(con, plante_id) is None:
            raise HTTPException(404, "plante inconnue")
        if cle is not None and db.emplacement(con, cle) is None:
            raise HTTPException(404, "emplacement inconnu")
        db.deplacer_plante(con, plante_id, cle)
    finally:
        con.close()
    return {"ok": True}


# ── Ajouter une plante par photo ──────────────────────────────────────

@app.get("/api/ia/etat")
def ia_etat():
    """L'interface a besoin de savoir si le bouton « photographier » sert a
    quelque chose avant de le proposer."""
    return {"disponible": ia.disponible(), "modele": ia.MODELES[0] if ia.MODELES else None}


@app.post("/api/identifier")
async def identifier(photos: list[UploadFile] = File(...), indice: str = Form(None)):
    """Identifie une plante et propose sa fiche. N'ECRIT RIEN.

    La fiche revient a l'interface pour relecture : une valeur inventee qui
    entre en base sans etre vue fausse les arrosages pendant des mois, et rien
    ne la signalerait.
    """
    if not ia.disponible():
        raise HTTPException(503, "aucune cle d'IA configuree")
    _quota_ia()
    if not photos:
        raise HTTPException(400, "au moins une photo est requise")

    octets = []
    for photo in photos[:3]:          # au-dela, on paie sans rien gagner
        contenu = await _lire_borne(photo)
        octets.append(contenu)

    try:
        fiche = ia.identifier(octets, indice=indice)
    except ia.IAIndisponible as exc:
        raise _ia_en_echec(exc) from exc

    # Collision : l'espece est peut-etre deja decrite. Mieux vaut reutiliser
    # une fiche relue qu'en empiler une seconde, generee.
    cle_connue, connue = _espece_proche(fiche)
    # On dessine aussi pour une espece DEJA connue qui n'a pas encore de
    # dessin : les 30 fiches ecrites en lot n'avaient pas de specimen a
    # photographier, et c'est justement le cas courant a l'usage — sinon la
    # seule plante qu'on ajoute vraiment reste sur sa silhouette de repli.
    if not connue or not connue.get("dessin_parametres"):
        params = _dessin_parametres_ou_rien(fiche, octets)
        fiche["dessin_parametres"] = params
        if connue and params:
            connue["dessin_parametres"] = params

    return {
        "fiche": fiche,
        "deja_connue": bool(connue),
        "cle_connue": cle_connue,
        "fiche_connue": connue,
        "emplacements": liste_emplacements(),
    }


def _dessin(fiche: dict, row) -> dict | None:
    """Le dessin d'une plante : la forme vient de l'espece, la teinte du pot
    vient de la plante. Deux crotons peuvent vivre dans deux pots differents,
    et c'est le pot qu'on reconnait en premier sur une vignette."""
    params = fiche.get("dessin_parametres")
    if not params:
        return None
    teinte = row["dessin_pot"] if "dessin_pot" in row.keys() else None
    if not teinte:
        return params
    return {**params, "pot": {**(params.get("pot") or {}), "teinte": teinte}}


def _dessin_parametres_ou_rien(fiche: dict, octets: list[bytes]) -> dict | None:
    """Ancre le dessin dans les photos plutot que dans la seule description.

    Sans photo, le modele imagine une plante generique : teste sur un croton,
    la description seule donnait un feuillage multicolore de catalogue, la
    photo le vrai feuillage etroit vert et jaune.

    Ne fait JAMAIS echouer l'identification : une fiche sans dessin fidele
    reste utilisable, elle retombe sur `dessin_proche`.
    """
    description = f"{fiche.get('nom_fr')} ({fiche.get('nom_latin')})"
    try:
        return ia.parametres_dessin(description, octets)
    except Exception as exc:
        log.warning("dessin parametrique indisponible pour %s : %s",
                    fiche.get("cle"), exc)
        return None


def _espece_proche(fiche: dict) -> tuple[str | None, dict | None]:
    """Cherche une fiche deja ecrite pour la meme plante.

    La cle exacte ne suffit pas : un modele a propose `schlumbergera-truncata`
    la ou le seed dit `schlumbergera`. Comparer aussi le GENRE — le premier
    mot du nom latin — evite d'empiler deux fiches pour la meme plante.
    """
    especes = db.especes()
    cle = fiche.get("cle")
    if cle in especes:
        return cle, especes[cle]

    genre = (fiche.get("nom_latin") or "").split()[:1]
    if not genre:
        return None, None
    genre = genre[0].lower()
    for c, f in especes.items():
        if (f.get("nom_latin") or "").split()[:1] and \
                f["nom_latin"].split()[0].lower() == genre:
            return c, f
    return None, None


@app.post("/api/plantes")
def creer_plante(payload: dict = Depends(corps_borne)):
    """Enregistre la plante relue. La fiche d'espece rejoint la base si elle
    est nouvelle ; le seed, lui, reste ecrit a la main."""
    fiche = payload.get("fiche") or {}
    nom = (payload.get("nom") or fiche.get("nom_fr") or "").strip()
    cle_espece = (payload.get("espece") or fiche.get("cle") or "").strip()
    if not nom or not cle_espece:
        raise HTTPException(400, "nom et espece sont requis")

    # La date se valide AVANT toute ecriture : refusee apres la creation de
    # la plante, elle laissait une plante sans premier arrosage — donc due
    # des le jour meme, ce qui est exactement ce qu'on voulait eviter.
    premier = payload.get("dernier_arrosage")
    jour_premier = _date_ou_aujourdhui(premier) if premier else None

    con = db.connexion()
    try:
        connue = db.especes().get(cle_espece)
        if connue is None:
            if not fiche.get("arrosage", {}).get("base_jours"):
                raise HTTPException(400, "fiche d'espece incomplete")
            db.enregistrer_espece(con, cle_espece, fiche, relue=True)
        elif fiche.get("dessin_parametres") and not connue.get("dessin_parametres"):
            # L'identification vient de dessiner une espece qu'on connaissait
            # sans dessin. On complete la fiche existante plutot que d'en
            # empiler une seconde — et sans toucher a son texte, relu.
            db.enregistrer_espece(
                con, cle_espece,
                {**connue, "dessin_parametres": fiche["dessin_parametres"]},
                relue=True)

        emplacement = payload.get("emplacement")
        if emplacement and db.emplacement(con, emplacement) is None:
            raise HTTPException(404, "emplacement inconnu")

        cle = _slug(nom)
        base, n = cle, 2
        while con.execute("SELECT 1 FROM plante WHERE cle=?", (cle,)).fetchone():
            cle, n = f"{base}-{n}", n + 1     # deux pachiras, deux cles

        plante_id = db.creer_plante(con, {
            "cle": cle, "nom": nom, "espece": cle_espece, "emplacement": emplacement,
            "pot_diametre_cm": payload.get("pot_diametre_cm"),
            "pot_matiere": payload.get("pot_matiere"),
            "dessin_pot": ((fiche.get("dessin_parametres") or {})
                           .get("pot") or {}).get("teinte"),
            "pot_drainage": payload.get("pot_drainage", True),
            "notes": payload.get("notes"),
        })

        # Le premier arrosage : sans lui, la plante serait due des le jour 1.
        if jour_premier:
            db.enregistrer_soin(con, cle, "arrosage", jour_premier,
                                note="premier arrosage")
    finally:
        con.close()
    return {"ok": True, "id": plante_id, "cle": cle}


# ── Docteur plante ────────────────────────────────────────────────────

async def _lire_photos(photos: list[UploadFile]) -> list[bytes]:
    if not photos:
        raise HTTPException(400, "au moins une photo est requise")
    out = []
    for p in photos[:3]:
        contenu = await _lire_borne(p)
        out.append(contenu)
    return out


def _contexte_plante(plante_id: int | None) -> dict | None:
    """La fiche complete sert de contexte au diagnostic : connaitre l'espece,
    le pot, la lumiere recue et le rythme d'arrosage evite de demander ce que
    l'application sait deja, et rend les questions plus utiles."""
    if not plante_id:
        return None
    try:
        return fiche_plante(int(plante_id))
    except HTTPException:
        return None


@app.post("/api/docteur/questions")
async def docteur_questions(photos: list[UploadFile] = File(...),
                            description: str = Form(""),
                            plante_id: str = Form(None)):
    """Premier temps : le modele pose des questions, il ne conclut pas."""
    if not ia.disponible():
        raise HTTPException(503, "aucune cle d'IA configuree")
    _quota_ia()
    octets = await _lire_photos(photos)
    try:
        return ia.questions_docteur(octets, description or "(rien de precise)",
                                    _contexte_plante(plante_id))
    except ia.IAIndisponible as exc:
        raise _ia_en_echec(exc) from exc


@app.post("/api/docteur/diagnostic")
async def docteur_diagnostic(photos: list[UploadFile] = File(...),
                             description: str = Form(""),
                             reponses: str = Form("[]"),
                             plante_id: str = Form(None)):
    """Second temps : le diagnostic, avec les reponses aux questions."""
    if not ia.disponible():
        raise HTTPException(503, "aucune cle d'IA configuree")
    _quota_ia()
    octets = await _lire_photos(photos)
    try:
        liste = json.loads(reponses)
    except json.JSONDecodeError as exc:
        raise HTTPException(400, "reponses illisibles") from exc
    if not isinstance(liste, list):
        raise HTTPException(400, "reponses attendues sous forme de liste")
    try:
        return ia.diagnostic(octets, description or "(rien de precise)", liste,
                             _contexte_plante(plante_id))
    except ia.IAIndisponible as exc:
        raise _ia_en_echec(exc) from exc


@app.post("/api/seed-rapport")
def seed_rapport():
    """Recharge le seed et dit ce qui a change. POST : une lecture n'ecrit jamais."""
    return JSONResponse(db.init())


IMMUABLE = "public, max-age=31536000, immutable"


class FichiersWeb(StaticFiles):
    """StaticFiles, mais le code n'est jamais mis en cache.

    L'interface est faite de modules ES que le navigateur garde agressivement.
    Sur un iPhone qui a ajoute la PWA a son ecran d'accueil, l'effet est qu'un
    deploiement passe INAPERCU : la page continue d'executer l'ancien code sans
    le moindre signe. Les images et la fonte, elles, ne changent jamais.
    """

    # Le DOCUMENT n'est jamais stocke. `no-cache` ne suffisait pas : un
    # navigateur qui avait garde index.html AVANT de voir l'en-tete le
    # resservait par fraicheur heuristique, et le tampon de version pose sur
    # les modules ne servait alors a rien — c'est le document qui porte les
    # URL tamponnees. Constate en direct : le reseau renvoyait le HTML
    # tamponne pendant que le DOM affichait l'ancien `app.js`.
    DOCUMENT = (".html", ".webmanifest")
    CODE = (".js", ".css")

    def file_response(self, *args, **kwargs):
        reponse = super().file_response(*args, **kwargs)
        chemin = str(getattr(reponse, "path", ""))
        if chemin.endswith(self.DOCUMENT):
            entete = "no-store, must-revalidate"
        elif chemin.endswith(self.CODE):
            entete = "no-cache"
        else:
            entete = "public, max-age=604800"
        reponse.headers["Cache-Control"] = entete
        return reponse

    async def get_response(self, path, scope):
        reponse = await super().get_response(path, scope)
        # Une URL tamponnee par le build ne changera jamais de contenu : le
        # navigateur n'a pas a redemander onze fois « rien de neuf ? » a chaque
        # ouverture. Le document, lui, reste frais : c'est lui qui porte le tampon.
        tampon = parse_qs(scope["query_string"].decode()).get("v", ["dev"])[0]
        if tampon != "dev" and not path.endswith(self.DOCUMENT):
            reponse.headers["Cache-Control"] = IMMUABLE
        return reponse


class FichiersPortraits(FichiersWeb):
    """Le nom d'un portrait est horodate : il ne changera jamais de contenu."""

    def file_response(self, *args, **kwargs):
        reponse = super().file_response(*args, **kwargs)
        reponse.headers["Cache-Control"] = IMMUABLE
        return reponse


# ── Modifier, archiver, portrait ──────────────────────────────────────

@app.patch("/api/plantes/{plante_id}")
def modifier_plante(plante_id: int, payload: dict = Depends(corps_borne)):
    """Corrige une plante mal saisie. La plante est alors verrouillee contre
    le seed : sinon le prochain redemarrage annulerait la correction."""
    champs = {k: v for k, v in payload.items() if k in db.CHAMPS_MODIFIABLES}
    if not champs:
        raise HTTPException(400, f"champs attendus parmi {sorted(db.CHAMPS_MODIFIABLES)}")
    if "nom" in champs and not str(champs["nom"] or "").strip():
        raise HTTPException(400, "le nom ne peut pas etre vide")
    if "espece" in champs and champs["espece"] not in db.especes():
        raise HTTPException(400, "espece inconnue")
    if "responsable" in champs and champs["responsable"] not in ("moi", "coloc"):
        raise HTTPException(400, "responsable attendu : moi ou coloc")
    if "pot_matiere" in champs and champs["pot_matiere"] not in (None, *moteur.MATIERES):
        raise HTTPException(400, f"matiere attendue parmi {list(moteur.MATIERES)}")
    if "pot_drainage" in champs:
        champs["pot_drainage"] = int(bool(champs["pot_drainage"]))
    con = db.connexion()
    try:
        if not db.modifier_plante(con, plante_id, champs):
            raise HTTPException(404, "plante inconnue")
    finally:
        con.close()
    return {"ok": True}


@app.delete("/api/plantes/{plante_id}")
def archiver_plante(plante_id: int):
    """Archive : la plante quitte l'accueil, son historique reste. Reversible."""
    con = db.connexion()
    try:
        if not db.archiver_plante(con, plante_id, aujourdhui()):
            raise HTTPException(404, "plante inconnue")
    finally:
        con.close()
    return {"ok": True}


@app.post("/api/plantes/{plante_id}/restaurer")
def restaurer_plante(plante_id: int):
    con = db.connexion()
    try:
        if not db.archiver_plante(con, plante_id, None):
            raise HTTPException(404, "plante inconnue")
    finally:
        con.close()
    return {"ok": True}


@app.post("/api/plantes/{plante_id}/portrait")
async def poser_portrait(plante_id: int, photo: UploadFile = File(...)):
    """Recoit un PNG detoure sur l'iPhone, le met en scene, le garde.

    L'original est conserve a cote : si l'etalonnage change un jour, on
    retraite tout sans redemander une seule photo.
    """
    contenu = await _lire_borne(photo)
    try:
        rendu = portrait.traiter(contenu)
    except portrait.PortraitInvalide as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(400, "image illisible") from exc

    con = db.connexion()
    try:
        row = db.plante(con, plante_id)
        if row is None:
            raise HTTPException(404, "plante inconnue")
        (PORTRAITS / "originaux").mkdir(parents=True, exist_ok=True)
        # Horodate dans le nom : le cache d'une semaine sur les images ne
        # peut pas servir l'ancien portrait sous la nouvelle URL.
        nom = f"{row['cle']}-{datetime.now(TZ):%Y%m%d%H%M%S}.png"
        (PORTRAITS / "originaux" / nom).write_bytes(contenu)
        (PORTRAITS / nom).write_bytes(rendu)
        _poser_derives(nom)
        ancien = row["portrait"]
        db.definir_portrait(con, plante_id, nom)
        if ancien and not ancien.startswith(EXEMPLES):
            souche = Path(ancien).stem
            for perime in (ancien, f"{souche}.webp", f"{souche}.carte.webp"):
                (PORTRAITS / perime).unlink(missing_ok=True)
    finally:
        con.close()
    return {"ok": True, "portrait": f"/portraits/{Path(nom).stem}.webp"}


@app.delete("/api/plantes/{plante_id}/portrait")
def retirer_portrait(plante_id: int):
    """Revient au dessin. L'original reste dans `originaux/`."""
    con = db.connexion()
    try:
        row = db.plante(con, plante_id)
        if row is None:
            raise HTTPException(404, "plante inconnue")
        db.definir_portrait(con, plante_id, None)
    finally:
        con.close()
    return {"ok": True}


JOURNAL_PHOTOS.mkdir(parents=True, exist_ok=True)
PORTRAITS.mkdir(parents=True, exist_ok=True)
app.mount("/portraits", FichiersPortraits(directory=PORTRAITS), name="portraits")
app.mount("/journal-photos", FichiersWeb(directory=JOURNAL_PHOTOS), name="journal")

# Le montage racine attrape tout : il doit rester le DERNIER.
if WEB.is_dir():
    app.mount("/", FichiersWeb(directory=WEB, html=True), name="web")
