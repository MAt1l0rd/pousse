"""Base SQLite et synchronisation depuis seed.yaml.

Partage des roles :
  seed.yaml  = l'inventaire et les fiches d'espece (versionne dans git, edite a la main)
  SQLite     = l'historique des soins (ce qui a ete fait, et quand)

Editer seed.yaml puis redemarrer le conteneur met a jour l'inventaire sans
jamais toucher a l'historique. Une plante retiree du seed est desactivee,
pas supprimee : son historique reste.
"""

from __future__ import annotations

import json
import os
import sqlite3
from datetime import date, timedelta
from pathlib import Path

import yaml

DB_PATH = Path(os.environ.get("POUSSE_DB", "data/pousse.db"))
# Resolu depuis le code, pas depuis le dossier courant : la CI lance les
# tests depuis n'importe ou, et un chemin relatif au cwd les faisait tous echouer.
_RACINE = Path(__file__).resolve().parent.parent
SEED_PATH = Path(os.environ.get("POUSSE_SEED", _RACINE / "seed.yaml"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS emplacement (
  cle          TEXT PRIMARY KEY,
  nom          TEXT NOT NULL,
  piece        TEXT,
  orientation  TEXT,
  distance_m   REAL,
  voilage      INTEGER DEFAULT 0,
  lux          INTEGER
);

CREATE TABLE IF NOT EXISTS plante (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  cle              TEXT UNIQUE NOT NULL,
  nom              TEXT NOT NULL,
  espece           TEXT NOT NULL,
  emplacement_cle  TEXT,
  pot_diametre_cm  REAL,
  pot_matiere      TEXT,
  pot_drainage     INTEGER DEFAULT 1,
  coef_perso       REAL DEFAULT 1.0,
  notes            TEXT,
  actif            INTEGER DEFAULT 1,
  -- `seed` = decrite dans seed.yaml · `app` = ajoutee depuis l'interface.
  -- La resynchronisation ne desactive que les `seed` : sans ce garde-fou,
  -- une plante ajoutee par l'app disparaitrait au premier redemarrage.
  source           TEXT DEFAULT 'seed',
  -- 1 = la plante a ete deplacee depuis l'app. La resynchronisation du seed
  -- cesse alors d'imposer son emplacement : sinon le prochain redemarrage
  -- ramenerait silencieusement la plante a sa place d'origine.
  emplacement_manuel INTEGER DEFAULT 0
);

-- Fiches d'espece creees depuis l'app. Le seed reste ecrit a la main et
-- versionne dans git ; celles-ci vivent en base, donc dans la sauvegarde. Meme
-- partage des roles que pour les emplacements.
CREATE TABLE IF NOT EXISTS espece (
  cle      TEXT PRIMARY KEY,
  fiche    TEXT NOT NULL,          -- la fiche entiere, en JSON
  creee_le TEXT NOT NULL,
  relue    INTEGER DEFAULT 0       -- validee par un humain
);

CREATE TABLE IF NOT EXISTS soin (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  plante_cle         TEXT NOT NULL,
  type               TEXT NOT NULL,
  date               TEXT NOT NULL,
  note               TEXT,
  hauteur_cm         REAL,
  nouvelles_feuilles INTEGER,
  photo              TEXT,
  symptomes          TEXT            -- liste JSON, vocabulaire ferme
);

-- Une entree peut porter PLUSIEURS photos : table dediee plutot qu une
-- colonne, sinon on encode une liste dans du texte et on la reparse partout.
CREATE TABLE IF NOT EXISTS soin_photo (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  soin_id INTEGER NOT NULL,
  fichier TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_photo_soin ON soin_photo(soin_id);
CREATE INDEX IF NOT EXISTS idx_soin_plante ON soin(plante_cle, type, date DESC);

-- Une ligne par jour ou le digest est parti : l'astuce "ca s'arrete tout seul".
CREATE TABLE IF NOT EXISTS digest (
  date     TEXT PRIMARY KEY,
  envoye_a TEXT,
  nb       INTEGER
);

-- Un rappel « ca fait longtemps » par plante et par jour d'envoi. Sert a ne
-- pas renvoyer la meme plante chaque matin : une alerte repetee devient du bruit.
CREATE TABLE IF NOT EXISTS rappel (
  plante_cle TEXT NOT NULL,
  date       TEXT NOT NULL,
  PRIMARY KEY (plante_cle, date)
);
"""

_especes: dict = {}
_especes_app: dict = {}


def connexion() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def especes() -> dict:
    """Les fiches du seed, completees par celles creees dans l'app.

    Le seed gagne en cas de collision : une fiche ecrite a la main fait
    autorite sur une fiche generee.

    Servie depuis un cache : `_soins()` appelle cette fonction une fois par
    plante et par requete. Interroger la base a chaque appel ouvrirait onze
    connexions pour afficher onze plantes.
    """
    return {**_especes_app, **_especes}


def _charger_especes_app(con: sqlite3.Connection) -> None:
    global _especes_app
    try:
        _especes_app = {r["cle"]: json.loads(r["fiche"])
                        for r in con.execute("SELECT cle, fiche FROM espece")}
    except sqlite3.OperationalError:
        _especes_app = {}      # table absente au tout premier demarrage


def espece_creee(con: sqlite3.Connection, cle: str) -> sqlite3.Row | None:
    return con.execute("SELECT * FROM espece WHERE cle = ?", (cle,)).fetchone()


def enregistrer_espece(con: sqlite3.Connection, cle: str, fiche: dict,
                       relue: bool = True) -> None:
    con.execute(
        """INSERT INTO espece (cle, fiche, creee_le, relue) VALUES (?,?,?,?)
           ON CONFLICT(cle) DO UPDATE SET fiche=excluded.fiche, relue=excluded.relue""",
        (cle, json.dumps(fiche, ensure_ascii=False), date.today().isoformat(), int(relue)),
    )
    con.commit()
    _charger_especes_app(con)


def creer_plante(con: sqlite3.Connection, champs: dict) -> int:
    """Ajoute une plante venue de l'app. `source='app'` la protege de la
    resynchronisation du seed."""
    cur = con.execute(
        """INSERT INTO plante (cle, nom, espece, emplacement_cle, pot_diametre_cm,
                               pot_matiere, pot_drainage, coef_perso, notes,
                               dessin_pot, actif, source, emplacement_manuel)
           VALUES (?,?,?,?,?,?,?,?,?,?,1,'app',1)""",
        (champs["cle"], champs["nom"], champs["espece"], champs.get("emplacement"),
         champs.get("pot_diametre_cm"), champs.get("pot_matiere"),
         int(bool(champs.get("pot_drainage", True))),
         float(champs.get("coef_perso") or 1.0), champs.get("notes"),
         champs.get("dessin_pot")),
    )
    con.commit()
    return cur.lastrowid


# Colonnes ajoutees apres la mise en service. `CREATE TABLE IF NOT EXISTS` ne
# touche pas une table existante : sans cette passe, la base de production
# garderait l ancien schema et les ecritures echoueraient a l execution.
_COLONNES_PLANTE = {"emplacement_manuel": "INTEGER DEFAULT 0",
                    "source": "TEXT DEFAULT 'seed'",
                    # La teinte du pot appartient a la PLANTE, pas a l espece :
                    # le dessin d espece porte la forme du feuillage, mais deux
                    # crotons peuvent vivre l un dans un pot noir, l autre en
                    # terre cuite. Prise sur la photo au moment de l ajout.
                    "dessin_pot": "TEXT",
                    # `moi` ou `coloc`. Les plantes des colocs sont masquees de
                    # l'accueil et ne declenchent jamais de rappel.
                    "responsable": "TEXT DEFAULT 'moi'",
                    # 1 = modifiee ou archivee depuis l'app : la resynchronisation
                    # du seed ne la touche plus du tout, meme logique que
                    # `emplacement_manuel`, etendue a toute la fiche.
                    "verrou_app": "INTEGER DEFAULT 0",
                    "archivee_le": "TEXT",
                    # Nom du fichier portrait (PNG detoure, traite), dans le volume.
                    "portrait": "TEXT"}

_COLONNES_ATTENDUES = {
    "hauteur_cm": "REAL",
    "nouvelles_feuilles": "INTEGER",
    "photo": "TEXT",
    "symptomes": "TEXT",
}

# Vocabulaire ferme : l interface propose ces quatre cases et rien d autre.
SYMPTOMES = ["feuilles-jaunes", "taches", "feuilles-seches", "nouvelles-pousses"]


def _migrer(con: sqlite3.Connection) -> list[str]:
    """Ajoute les colonnes manquantes a `soin`. Idempotent."""
    presentes_p = {r["name"] for r in con.execute("PRAGMA table_info(plante)")}
    for nom, typ in _COLONNES_PLANTE.items():
        if nom not in presentes_p:
            con.execute(f"ALTER TABLE plante ADD COLUMN {nom} {typ}")

    presentes = {r["name"] for r in con.execute("PRAGMA table_info(soin)")}
    ajoutees = []
    for nom, typ in _COLONNES_ATTENDUES.items():
        if nom not in presentes:
            con.execute(f"ALTER TABLE soin ADD COLUMN {nom} {typ}")
            ajoutees.append(nom)

    # L ancienne colonne `photo` portait une photo unique : la verser dans la
    # table, puis la laisser vide. On ne la supprime pas — SQLite le fait mal,
    # et une colonne morte ne coute rien.
    for r in con.execute("SELECT id, photo FROM soin WHERE photo IS NOT NULL"):
        con.execute("INSERT INTO soin_photo (soin_id, fichier) VALUES (?,?)",
                    (r["id"], r["photo"]))
        con.execute("UPDATE soin SET photo = NULL WHERE id = ?", (r["id"],))
    return ajoutees


def init() -> dict:
    """Cree le schema, charge les fiches d'espece, synchronise l'inventaire.

    Retourne un petit rapport, affiche au demarrage : sans lui, une faute de
    frappe dans une cle d'espece passe inapercue jusqu'a ce qu'une plante
    disparaisse de l'ecran.
    """
    global _especes

    con = connexion()
    con.executescript(SCHEMA)
    _migrer(con)
    con.commit()

    seed = yaml.safe_load(SEED_PATH.read_text(encoding="utf-8")) or {}
    _especes = seed.get("especes") or {}
    _charger_especes_app(con)

    rapport = {"especes": len(_especes) + len(_especes_app), "emplacements": 0, "plantes": 0,
               "desactivees": 0, "bootstrap": 0, "inconnues": []}

    for e in seed.get("emplacements") or []:
        con.execute(
            """INSERT INTO emplacement (cle, nom, piece, orientation, distance_m, voilage, lux)
               VALUES (?,?,?,?,?,?,?)
               ON CONFLICT(cle) DO UPDATE SET
                 nom=excluded.nom, piece=excluded.piece, orientation=excluded.orientation,
                 distance_m=excluded.distance_m, voilage=excluded.voilage, lux=excluded.lux""",
            (e["cle"], e["nom"], e.get("piece"), e.get("orientation"),
             e.get("distance_m"), int(bool(e.get("voilage"))), e.get("lux")),
        )
        rapport["emplacements"] += 1

    cles_seed = []
    for p in seed.get("plantes") or []:
        if p["espece"] not in _especes:
            rapport["inconnues"].append(f"{p['cle']} -> espece '{p['espece']}'")
            continue
        cles_seed.append(p["cle"])
        verrou = con.execute("SELECT 1 FROM plante WHERE cle=? AND verrou_app=1",
                             (p["cle"],)).fetchone()
        if verrou:
            continue
        con.execute(
            """INSERT INTO plante (cle, nom, espece, emplacement_cle, pot_diametre_cm,
                                   pot_matiere, pot_drainage, coef_perso, notes,
                                   responsable, portrait, actif)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,1)
               ON CONFLICT(cle) DO UPDATE SET
                 nom=excluded.nom, espece=excluded.espece,
                 -- `portrait` n'est pas repris ici : l'app en est maitre ensuite.
                 -- L'app gagne sur le seed une fois la plante deplacee.
                 emplacement_cle=CASE WHEN plante.emplacement_manuel = 1
                                      THEN plante.emplacement_cle
                                      ELSE excluded.emplacement_cle END,
                 pot_diametre_cm=excluded.pot_diametre_cm, pot_matiere=excluded.pot_matiere,
                 pot_drainage=excluded.pot_drainage, coef_perso=excluded.coef_perso,
                 notes=excluded.notes, responsable=excluded.responsable, actif=1""",
            (p["cle"], p["nom"], p["espece"], p.get("emplacement"), p.get("pot_diametre_cm"),
             p.get("pot_matiere"), int(bool(p.get("pot_drainage", True))),
             float(p.get("coef_perso") or 1.0), p.get("notes"),
             p.get("responsable") or "moi", p.get("portrait")),
        )
        rapport["plantes"] += 1

        # Amorcage : sans dernier arrosage connu, tout serait du le jour 1.
        d = p.get("dernier_arrosage")
        if d is None and p.get("arrose_il_y_a") is not None:
            d = date.today() - timedelta(days=int(p["arrose_il_y_a"]))
        if d:
            existe = con.execute(
                "SELECT 1 FROM soin WHERE plante_cle=? AND type='arrosage' LIMIT 1", (p["cle"],)
            ).fetchone()
            if not existe:
                con.execute("INSERT INTO soin (plante_cle, type, date, note) VALUES (?,?,?,?)",
                            (p["cle"], "arrosage", str(d), "amorcage seed"))
                rapport["bootstrap"] += 1

    if cles_seed:
        marques = ",".join("?" * len(cles_seed))
        cur = con.execute(
            f"UPDATE plante SET actif=0 WHERE source='seed' AND verrou_app=0 "
            f"AND cle NOT IN ({marques})",
            cles_seed)
        rapport["desactivees"] = cur.rowcount

    con.commit()
    con.close()
    return rapport


# ── Lectures ──────────────────────────────────────────────────────────

VUES = {
    # Par defaut : les miennes. C'est aussi ce que lisent le digest et les badges.
    "moi": "p.actif = 1 AND COALESCE(p.responsable, 'moi') = 'moi'",
    "colocs": "p.actif = 1 AND p.responsable = 'coloc'",
    "archivees": "p.actif = 0 AND p.archivee_le IS NOT NULL",
}


def plantes(con: sqlite3.Connection, vue: str = "moi") -> list[sqlite3.Row]:
    return con.execute(
        f"""SELECT p.*, e.nom AS emplacement_nom, e.piece, e.orientation,
                  e.distance_m, e.voilage, e.lux
           FROM plante p LEFT JOIN emplacement e ON e.cle = p.emplacement_cle
           WHERE {VUES[vue]}
           ORDER BY e.piece IS NULL, e.piece, p.nom"""
    ).fetchall()


CHAMPS_MODIFIABLES = {"nom", "espece", "pot_diametre_cm", "pot_matiere", "pot_drainage",
                      "coef_perso", "notes", "responsable"}


def modifier_plante(con: sqlite3.Connection, plante_id: int, champs: dict) -> bool:
    """Modifie une plante depuis l'app et la verrouille contre le seed."""
    champs = {k: v for k, v in champs.items() if k in CHAMPS_MODIFIABLES}
    sets = ", ".join(f"{k} = ?" for k in champs)
    cur = con.execute(
        f"UPDATE plante SET {sets + ', ' if sets else ''}verrou_app = 1 WHERE id = ?",
        (*champs.values(), plante_id),
    )
    con.commit()
    return cur.rowcount > 0


def archiver_plante(con: sqlite3.Connection, plante_id: int, jour: date | None) -> bool:
    """Archive (jour donne) ou restaure (None). L'historique n'est jamais touche."""
    cur = con.execute(
        "UPDATE plante SET actif = ?, archivee_le = ?, verrou_app = 1 WHERE id = ?",
        (0 if jour else 1, jour.isoformat() if jour else None, plante_id),
    )
    con.commit()
    return cur.rowcount > 0


def definir_portrait(con: sqlite3.Connection, plante_id: int, fichier: str | None) -> None:
    con.execute("UPDATE plante SET portrait = ? WHERE id = ?", (fichier, plante_id))
    con.commit()


# L'historique d'avant cette date a ete dicte par l'ancien calendrier (« a
# arroser aujourd'hui », souvent valide d'un « Tout fait » groupe) : en
# apprendre reproduirait le rythme trop court qu'on cherche a quitter.
APPRENTISSAGE_DEPUIS = "2026-10-22"

# Ni un « Tout fait » groupe ni une date d'amorcage ne disent quand la terre
# etait seche : ils ne comptent jamais dans le rythme.
NOTES_EXCLUES = ("tout-fait", "amorcage seed")


def dates_arrosage(con: sqlite3.Connection) -> dict[str, list[date]]:
    """{plante_cle: [dates d'arrosage]} — l'historique dont on apprend le rythme.

    Seuls les arrosages notes a la main, plante par plante, depuis le passage
    aux rappels. Le DERNIER arrosage, lui, se lit toujours sur tout l'historique
    (`derniers_soins`) : il n'y a aucune raison de l'ignorer.
    """
    out: dict[str, list[date]] = {}
    for r in con.execute(
        f"""SELECT plante_cle, date FROM soin
            WHERE type='arrosage' AND date >= ?
              AND COALESCE(note, '') NOT IN ({",".join("?" * len(NOTES_EXCLUES))})
            ORDER BY date""", (APPRENTISSAGE_DEPUIS, *NOTES_EXCLUES)):
        out.setdefault(r["plante_cle"], []).append(date.fromisoformat(r["date"]))
    return out


def rappels_recents(con: sqlite3.Connection, depuis: date) -> set[str]:
    rows = con.execute("SELECT DISTINCT plante_cle FROM rappel WHERE date >= ?",
                       (depuis.isoformat(),))
    return {r["plante_cle"] for r in rows}


def noter_rappels(con: sqlite3.Connection, cles: list[str], jour: date) -> None:
    con.executemany("INSERT OR IGNORE INTO rappel (plante_cle, date) VALUES (?,?)",
                    [(c, jour.isoformat()) for c in cles])
    con.commit()


def emplacements(con: sqlite3.Connection) -> list[sqlite3.Row]:
    return con.execute(
        """SELECT e.*, (SELECT COUNT(*) FROM plante p
                        WHERE p.emplacement_cle = e.cle AND p.actif = 1) AS nb_plantes
           FROM emplacement e ORDER BY e.piece, e.nom"""
    ).fetchall()


def emplacement(con: sqlite3.Connection, cle: str) -> sqlite3.Row | None:
    return con.execute("SELECT * FROM emplacement WHERE cle = ?", (cle,)).fetchone()


def creer_emplacement(con: sqlite3.Connection, cle: str, champs: dict) -> None:
    con.execute(
        """INSERT INTO emplacement (cle, nom, piece, orientation, distance_m, voilage, lux)
           VALUES (?,?,?,?,?,?,?)""",
        (cle, champs["nom"], champs.get("piece"), champs.get("orientation"),
         champs.get("distance_m"), int(bool(champs.get("voilage"))), champs.get("lux")),
    )
    con.commit()


def modifier_emplacement(con: sqlite3.Connection, cle: str, champs: dict) -> bool:
    autorises = {"nom", "piece", "orientation", "distance_m", "voilage", "lux"}
    champs = {k: v for k, v in champs.items() if k in autorises}
    if not champs:
        return False
    set_sql = ", ".join(f"{k} = ?" for k in champs)
    cur = con.execute(f"UPDATE emplacement SET {set_sql} WHERE cle = ?",
                      [*champs.values(), cle])
    con.commit()
    return cur.rowcount > 0


def supprimer_emplacement(con: sqlite3.Connection, cle: str) -> bool:
    cur = con.execute("DELETE FROM emplacement WHERE cle = ?", (cle,))
    con.commit()
    return cur.rowcount > 0


def deplacer_plante(con: sqlite3.Connection, plante_id: int, emplacement_cle: str | None) -> bool:
    """Deplace une plante et marque l'emplacement comme choisi a la main."""
    cur = con.execute(
        "UPDATE plante SET emplacement_cle = ?, emplacement_manuel = 1 WHERE id = ?",
        (emplacement_cle, plante_id),
    )
    con.commit()
    return cur.rowcount > 0


def plante(con: sqlite3.Connection, plante_id: int) -> sqlite3.Row | None:
    return con.execute(
        """SELECT p.*, e.nom AS emplacement_nom, e.piece, e.orientation,
                  e.distance_m, e.voilage, e.lux
           FROM plante p LEFT JOIN emplacement e ON e.cle = p.emplacement_cle
           WHERE p.id = ?""", (plante_id,)
    ).fetchone()


def derniers_soins(con: sqlite3.Connection) -> dict[tuple[str, str], date]:
    """{(plante_cle, type): derniere date} — une requete pour tout le monde."""
    rows = con.execute(
        "SELECT plante_cle, type, MAX(date) AS d FROM soin GROUP BY plante_cle, type"
    ).fetchall()
    return {(r["plante_cle"], r["type"]): date.fromisoformat(r["d"]) for r in rows}


def historique(con: sqlite3.Connection, cle: str, limite: int = 10) -> list[sqlite3.Row]:
    return con.execute(
        "SELECT type, date, note FROM soin WHERE plante_cle=? ORDER BY date DESC, id DESC LIMIT ?",
        (cle, limite),
    ).fetchall()


def enregistrer_soin(con: sqlite3.Connection, cle: str, type_soin: str, jour: date,
                     note: str | None = None, hauteur_cm: float | None = None,
                     nouvelles_feuilles: int | None = None,
                     symptomes: list[str] | None = None) -> int:
    """Enregistre un soin. Tout est optionnel sauf la plante, le type et la date.

    Retourne l id de la ligne : l interface en a besoin pour y rattacher
    une photo dans un second temps (l upload est un appel separe).
    """
    cur = con.execute(
        """INSERT INTO soin (plante_cle, type, date, note, hauteur_cm,
                            nouvelles_feuilles, symptomes)
           VALUES (?,?,?,?,?,?,?)""",
        (cle, type_soin, jour.isoformat(), note, hauteur_cm, nouvelles_feuilles,
         json.dumps(symptomes) if symptomes else None),
    )
    con.commit()
    return cur.lastrowid


def journal(con: sqlite3.Connection, cle: str | None = None, limite: int = 50) -> list:
    """Le journal, d une plante ou de toutes, du plus recent au plus ancien."""
    sql = """SELECT s.id, s.plante_cle, s.type, s.date, s.note, s.hauteur_cm,
                    s.nouvelles_feuilles, s.symptomes,
                    p.nom AS plante, p.id AS plante_id
             FROM soin s JOIN plante p ON p.cle = s.plante_cle"""
    args: list = []
    if cle:
        sql += " WHERE s.plante_cle = ?"
        args.append(cle)
    sql += " ORDER BY s.date DESC, s.id DESC LIMIT ?"
    args.append(limite)
    return con.execute(sql, args).fetchall()


def soin_par_id(con: sqlite3.Connection, soin_id: int):
    return con.execute("SELECT * FROM soin WHERE id = ?", (soin_id,)).fetchone()


def modifier_soin(con: sqlite3.Connection, soin_id: int, champs: dict) -> bool:
    """Modifie les champs fournis d une entree. Les autres ne bougent pas."""
    autorises = {"date", "note", "hauteur_cm", "nouvelles_feuilles", "type", "symptomes"}
    champs = {k: v for k, v in champs.items() if k in autorises}
    if not champs:
        return False
    set_sql = ", ".join(f"{k} = ?" for k in champs)
    cur = con.execute(f"UPDATE soin SET {set_sql} WHERE id = ?",
                      [*champs.values(), soin_id])
    con.commit()
    return cur.rowcount > 0


def supprimer_soin(con: sqlite3.Connection, soin_id: int) -> bool:
    con.execute("DELETE FROM soin_photo WHERE soin_id = ?", (soin_id,))
    cur = con.execute("DELETE FROM soin WHERE id = ?", (soin_id,))
    con.commit()
    return cur.rowcount > 0


def photos_par_soin(con: sqlite3.Connection, ids: list[int]) -> dict[int, list[str]]:
    """{soin_id: [fichiers]} — une requete pour tout le journal."""
    if not ids:
        return {}
    marques = ",".join("?" * len(ids))
    out: dict[int, list[str]] = {}
    for r in con.execute(
        f"SELECT soin_id, fichier FROM soin_photo WHERE soin_id IN ({marques}) ORDER BY id",
        ids,
    ):
        out.setdefault(r["soin_id"], []).append(r["fichier"])
    return out


def ajouter_photo(con: sqlite3.Connection, soin_id: int, fichier: str) -> None:
    con.execute("INSERT INTO soin_photo (soin_id, fichier) VALUES (?,?)", (soin_id, fichier))
    con.commit()


def compter_photos(con: sqlite3.Connection, soin_id: int) -> int:
    return con.execute("SELECT COUNT(*) c FROM soin_photo WHERE soin_id = ?",
                       (soin_id,)).fetchone()["c"]
