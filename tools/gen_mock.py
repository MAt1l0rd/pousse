"""Genere web/lib/mock.js a partir de seed.yaml et du VRAI moteur.

Importer api.moteur plutot que de reimplementer ses calculs garantit une
chose : les formes que consomme l'interface sont exactement celles que
l'API renverra. Le jour ou le mock disparait, rien ne bouge cote ecrans.

    uv run python tools/gen_mock.py
"""
import json
import sys
from datetime import date, timedelta
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))

import yaml  # noqa: E402

from api import moteur  # noqa: E402

JOUR = date(2026, 8, 31)

# Journal fictif : (cle, jours avant aujourd'hui, type, note, symptomes, mesures)
JOURNAL = [
    ("philodendron-brasil", 118, "rempotage", "Coupe basse, terreau + perlite.", [], None),
    ("philodendron-brasil", 112, "observation", "Deux nouvelles feuilles depuis le rempotage.", ["nouvelles-pousses"], {"hauteur_cm": 14, "feuilles": 17}),
    ("philodendron-brasil", 74, "observation", None, [], {"hauteur_cm": 17, "feuilles": 21}),
    ("philodendron-brasil", 40, "observation", "Une feuille presque toute lime.", ["nouvelles-pousses"], {"hauteur_cm": 20, "feuilles": 26}),
    ("philodendron-brasil", 12, "observation", None, [], {"hauteur_cm": 22, "feuilles": 29}),
    ("philodendron-brasil", 8, "arrosage", None, [], None),
    ("pachira-creme", 25, "fertilisation", None, [], None),
    ("pachira-creme", 9, "arrosage", None, [], None),
    ("pilea-sugar", 63, "observation", "Trois rejets a la base, a separer un jour.", ["nouvelles-pousses"], {"hauteur_cm": 18, "feuilles": 9}),
    ("pilea-sugar", 33, "nettoyage", "Poussiere sur les feuilles, chiffon humide.", [], None),
    ("pilea-sugar", 8, "observation", None, [], {"hauteur_cm": 21, "feuilles": 12}),
    ("pilea-sugar", 4, "arrosage", None, [], None),
    ("croton", 30, "observation", "Une feuille du bas a seche.", ["feuilles-seches"], None),
    ("croton", 3, "arrosage", None, [], None),
    ("pachira-gris", 5, "arrosage", None, [], None),
    ("zz-plant", 45, "arrosage", "Un mois sans rien, elle va tres bien.", [], None),
    ("zz-plant", 12, "arrosage", None, [], None),
    ("fougere-crispy-wave", 15, "observation", "Une fronde jaunit au centre.", ["feuilles-jaunes"], None),
    ("fougere-crispy-wave", 5, "arrosage", None, [], None),
]

def iso(jours_avant):
    return (JOUR - timedelta(days=jours_avant)).isoformat()


def construire():
    seed = yaml.safe_load((RACINE / "seed.yaml").read_text(encoding="utf-8"))
    especes, plantes = seed["especes"], seed["plantes"]
    lieux = {e["cle"]: e for e in seed["emplacements"]}

    derniers = {}
    for cle, avant, type_soin, *_ in JOURNAL:
        if type_soin == "observation":
            continue
        d = JOUR - timedelta(days=avant)
        if derniers.get((cle, type_soin), date.min) < d:
            derniers[(cle, type_soin)] = d

    sortie = []
    for i, p in enumerate(plantes, start=1):
        cle = p["cle"]
        lieu, diametre = lieux[p["emplacement"]], p["pot_diametre_cm"]
        lum = moteur.categorie_lumiere(lieu.get("orientation"), lieu.get("distance_m"),
                                       bool(lieu.get("voilage")), lieu.get("lux"))
        fiche = especes.get(p["espece"], {})
        contexte = {"pot_diametre_cm": diametre, "pot_matiere": p.get("pot_matiere"),
                    "pot_drainage": True, "coef_perso": 1.0}

        soins = []
        for type_soin in moteur.TYPES:
            e = moteur.echeance(type_soin, fiche, contexte, lum,
                                derniers.get((cle, type_soin)), JOUR)
            if not e:
                continue
            conf = fiche.get(type_soin) or moteur.DEFAUTS.get(type_soin) or {}
            txt = (conf.get("comment") or "").strip()
            if type_soin == "arrosage":
                ml = moteur.volume_arrosage_ml(diametre, conf.get("volume_ratio", 0.25))
                if ml:
                    txt = f"Environ {ml} ml. {txt}".strip()
            e["comment"] = txt or None
            soins.append(e)

        journal = []
        for j, (c, avant, type_soin, note, symptomes, mesures) in enumerate(JOURNAL):
            if c != cle:
                continue
            journal.append({
                "id": 1000 + j, "type": type_soin,
                "type_label": moteur.LABELS[type_soin], "date": iso(avant),
                "note": note, "symptomes": symptomes, "mesures": mesures,
                "photos": [],
            })
        journal.sort(key=lambda e: e["date"], reverse=True)

        matiere = moteur.MATIERES.get(p.get("pot_matiere") or "", (None, None))[1]
        sortie.append({
            "id": i, "cle": cle, "nom": p["nom"],
            "espece": fiche.get("nom_latin", p["espece"]),
            "nom_fr": fiche.get("nom_fr"),
            "piece": lieu["piece"], "emplacement": lieu["nom"],
            "emplacement_lumiere": moteur.LUMIERE_LABELS[lum],
            "photo": None,
            "portrait": p.get("portrait"),
            "portrait_carte": (p.get("portrait") or "").replace(".webp", ".carte.webp") or None,
            "pot": f"{(matiere or '').capitalize()} {diametre:g} cm".strip(),
            "lumiere_badge": fiche.get("lumiere_badge"),
            "lumiere_texte": (fiche.get("lumiere_texte") or "").strip() or None,
            "arrosage_comment": next((s["comment"] for s in soins
                                      if s["type"] == "arrosage"), None),
            "toxique_animaux": fiche.get("toxique_animaux"),
            "notes": p.get("notes"),
            "soins": soins, "journal": journal,
        })
    return sortie


def main():
    plantes = construire()
    pieces = list(dict.fromkeys(p["piece"] for p in plantes))
    dus = sum(1 for p in plantes for s in p["soins"] if s["du"])
    corps = json.dumps(plantes, ensure_ascii=False, indent=2)
    cible = RACINE / "web" / "lib" / "mock.js"
    cible.write_text(
        "// Genere par tools/gen_mock.py — ne pas editer a la main.\n"
        "// Les echeances viennent du vrai moteur (api/moteur.py), donc les\n"
        "// formes sont celles que l'API renverra.\n"
        f"const FIGE = '{JOUR.isoformat()}';\n"
        "// La demo suit le calendrier : toutes ses dates glissent jusqu'a aujourd'hui.\n"
        "const deux = n => String(n).padStart(2, '0');\n"
        "const jourLocal = d => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;\n"
        "export const JOUR = jourLocal(new Date());\n"
        "const ECART = Math.round((Date.parse(JOUR) - Date.parse(FIGE)) / 864e5);\n"
        "const glisse = d => new Date(Date.parse(d) + ECART * 864e5).toISOString().slice(0, 10);\n"
        "// Intervalles calcules pour l'ete : la demo n'affiche donc pas de saison.\n"
        "export const SAISON = '';\n"
        f"export const PIECES = {json.dumps(pieces, ensure_ascii=False)};\n"
        f"const FIGEES = {corps};\n"
        "export const PLANTES = JSON.parse(JSON.stringify(FIGEES),\n"
        "  (_, v) => (typeof v === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(v) ? glisse(v) : v));\n",
        encoding="utf-8")
    print(f"{cible.relative_to(RACINE)} : {len(plantes)} plantes, {dus} soins dus")
    for p in plantes:
        d = [s for s in p["soins"] if s["du"]]
        if d:
            print("  du :", p["nom"], "—", ", ".join(
                f"{s['type_label']}" + (f" (+{s['retard_jours']} j)" if s["retard_jours"] else "")
                for s in d))


if __name__ == "__main__":
    main()
