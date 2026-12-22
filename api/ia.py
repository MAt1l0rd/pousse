"""Identification d'une plante par photo, fiche de soin et docteur.

Deux familles de services, au choix de la personne qui installe l'app :

- `gemini` : l'API de Google, par son SDK ;
- `openai` : tout service qui parle le protocole « chat completions »
  (OpenAI, OpenRouter, Mistral, ou un modele local servi par Ollama).

Le reste du fichier ne sait pas lequel repond : `_generer` est le seul point
de passage. Ajouter un service, c'est ajouter une branche la.

⚠️ Les schemas sont ecrits A LA MAIN, dans le dialecte de Gemini : il n'accepte
qu'un sous-ensemble de JSON Schema (`nullable`, pas d'`anyOf`, ni `title`, ni
`$ref`). `_schema_standard` les traduit pour les autres services.
"""

from __future__ import annotations

import base64
import io
import json
import logging
import os
import re
import time

import httpx

log = logging.getLogger("pousse.ia")

FOURNISSEUR = os.environ.get("POUSSE_AI_PROVIDER", "").strip().lower() or "gemini"
CLE = os.environ.get("POUSSE_AI_KEY", "").strip()
URL = os.environ.get("POUSSE_AI_URL", "").strip().rstrip("/")
URL_OPENAI = "https://api.openai.com/v1"
DELAI_S = 90

# Essayes dans l'ordre : le suivant prend le relais si le premier est sature.
CASCADE_GEMINI = ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]
MODELES = [m.strip() for m in os.environ.get("POUSSE_AI_MODELS", "").split(",")
           if m.strip()] or (CASCADE_GEMINI if FOURNISSEUR == "gemini" else [])

# Vocabulaire ferme, repris de moteur.py. Le modele ne peut pas en inventer.
MATIERES = ["terre_cuite", "plastique", "ceramique", "metal", "suspendu"]
SOINS = ["arrosage", "fertilisation", "rotation", "nettoyage", "rempotage"]

# Les silhouettes deja dessinees a la main : le modele choisit la plus proche.
DESSINS = ["monstera-adansonii", "fittonia", "pilea-peperomioides",
           "dracaena-trifasciata", "cactus", "chlorophytum-comosum",
           "asplenium-nidus", "pachira-aquatica", "schlumbergera"]


class IAIndisponible(RuntimeError):
    """Aucune cle, ou l'API n'a rien pu rendre. L'appelant doit le dire
    clairement plutot que de faire semblant d'avoir une fiche."""


def disponible() -> bool:
    """Un modele local n'a pas de cle : une adresse explicite suffit alors."""
    if FOURNISSEUR == "openai":
        return bool(MODELES and (CLE or URL))
    return FOURNISSEUR == "gemini" and bool(CLE)


# ── Le schema de sortie ───────────────────────────────────────────────
# Il decrit EXACTEMENT une fiche d'espece telle que le moteur la consomme.
# Tout champ absent ici devrait etre invente ailleurs, donc il n'y en a pas.

_SOIN_SIMPLE = {
    "type": "OBJECT",
    "properties": {"base_jours": {"type": "INTEGER"}},
    "required": ["base_jours"],
}

SCHEMA_FICHE = {
    "type": "OBJECT",
    "properties": {
        "cle": {"type": "STRING"},
        "nom_fr": {"type": "STRING"},
        "nom_latin": {"type": "STRING"},
        "confiance": {"type": "NUMBER"},
        "alternatives": {"type": "ARRAY", "items": {"type": "STRING"}},
        "arrosage": {
            "type": "OBJECT",
            "properties": {
                "base_jours": {"type": "INTEGER"},
                "hiver_facteur": {"type": "NUMBER"},
                "min_jours": {"type": "INTEGER"},
                "max_jours": {"type": "INTEGER"},
                "volume_ratio": {"type": "NUMBER"},
                "comment": {"type": "STRING"},
            },
            "required": ["base_jours", "hiver_facteur", "min_jours", "max_jours",
                         "volume_ratio", "comment"],
        },
        "fertilisation": _SOIN_SIMPLE,
        "rempotage": {
            "type": "OBJECT",
            "properties": {"base_mois": {"type": "INTEGER"},
                           "comment": {"type": "STRING", "nullable": True}},
            "required": ["base_mois"],
        },
        "sans": {"type": "ARRAY", "items": {"type": "STRING", "enum": SOINS}},
        "lumiere_niveau": {"type": "INTEGER"},
        "lumiere_label": {"type": "STRING"},
        "lumiere_ombre_ok": {"type": "BOOLEAN"},
        "lumiere_restriction": {"type": "STRING", "nullable": True},
        "lumiere_texte": {"type": "STRING"},
        "toxique_animaux": {"type": "BOOLEAN"},
        "pot_diametre_cm": {"type": "NUMBER", "nullable": True},
        "pot_matiere": {"type": "STRING", "enum": MATIERES, "nullable": True},
        "dessin_proche": {"type": "STRING", "enum": DESSINS},
    },
    "required": ["cle", "nom_fr", "nom_latin", "confiance", "arrosage",
                 "lumiere_niveau", "lumiere_label", "lumiere_ombre_ok",
                 "lumiere_texte", "toxique_animaux", "dessin_proche"],
}

PROMPT = """Tu regardes une ou plusieurs photos d'une plante d'interieur, prises
chez quelqu'un. Identifie l'espece et redige sa fiche de soin.

CE QUI COMPTE LE PLUS
`arrosage.base_jours` est l'intervalle d'arrosage en JOURS, en ETE, pour une
condition de REFERENCE precise : pot en plastique de 18 cm, drainage correct,
lumiere moyenne, interieur a 21 degres. Le programme corrige ensuite ce nombre
selon la saison, la taille et la matiere du pot, et la lumiere reelle. Ne
corrige donc RIEN toi-meme : donne le chiffre de reference, pas une estimation
adaptee a ce que tu vois sur la photo.

Reperes pour te calibrer : monstera 9 · pothos 8 · ficus lyrata 8 ·
sansevieria 21 · ZZ 21 · calathea 5 · fougere de Boston 4 · cactus 24 ·
aloe 18 · orchidee phalaenopsis 7.

`hiver_facteur` multiplie cet intervalle en hiver : environ 1,3 pour une
plante qui ne doit jamais secher, 1,5 a 1,8 pour un feuillage courant, 2 a 3
pour une succulente ou un cactus.

`min_jours` et `max_jours` sont des garde-fous : meme dans les conditions les
plus extremes, on n'arrose jamais plus souvent que `min_jours` ni plus
rarement que `max_jours`.

`volume_ratio` est la part du volume du pot a donner en eau, entre 0,18 et
0,30.

LA LUMIERE
`lumiere_niveau` : 0 = tout accepte, meme l'ombre · 1 = moyenne · 2 = vive
indirecte · 3 = plein soleil direct indispensable.
`lumiere_ombre_ok` : vrai seulement si la plante VIT bien en faible lumiere.
`lumiere_restriction` : ce qu'elle ne supporte pas, en deux ou trois mots
("soleil direct", "soleil de midi"), ou null si elle ne craint rien.
⚠️ `lumiere_texte` ne doit JAMAIS contredire ces champs. Si tu ecris qu'elle
supporte l'ombre, `lumiere_ombre_ok` doit etre vrai. Si tu ecris qu'elle
craint le soleil, `lumiere_restriction` doit etre rempli.

LES TEXTES
`arrosage.comment` s'adresse a quelqu'un debout devant sa plante, un arrosoir
a la main : comment savoir qu'il est temps, par le haut ou par trempage,
combien laisser secher, et le piege propre a cette espece. Trois a cinq
phrases. Pas de superlatif du type "la plus assoiffee" : d'autres fiches en
revendiquent deja.
`lumiere_texte` : ou la poser concretement, en termes de fenetre et de
distance. Deux a quatre phrases.

Ecris en francais, sans emoji, et surtout SANS T'ADRESSER AU LECTEUR : pas de
"vous", pas de "tu", pas d'imperatif a la deuxieme personne. Les fiches
existantes sont impersonnelles — "Laisser secher les 3 premiers cm", "Arroser
par le haut jusqu'a ecoulement", "Ne jamais mouiller le coeur de la rosette".
Une fiche qui vouvoie detonne immediatement a cote des autres.

LE RESTE
`cle` : un identifiant en minuscules sans accents avec des tirets, tire du nom
latin (exemple : "alocasia-zebrina").
`sans` : les soins que cette espece ne demande PAS. Un cactus n'a pas besoin
qu'on nettoie ses feuilles, une orchidee qu'on la tourne.
`confiance` : entre 0 et 1, ta certitude sur l'identification.
`alternatives` : les autres especes plausibles, s'il y en a.
`pot_diametre_cm` et `pot_matiere` : seulement si la photo les montre
clairement. Sinon null — quelqu'un les saisira.

`dessin_proche` : parmi la liste imposee par le schema, la plante dont la
SILHOUETTE ressemble le plus a celle des photos — pas l'espece la plus
proche botaniquement. Ce qui compte est la forme generale : une rosette de
feuilles larges, des disques ronds sur de longs petioles, des lames
dressees, des raquettes, des segments plats, un tronc tresse. Une plante
grimpante a feuilles perforees se rapproche de monstera-adansonii, une
succulente dressee de dracaena-trifasciata.
"""


def _client():
    if not CLE:
        raise IAIndisponible("POUSSE_AI_KEY n'est pas definie")
    from google import genai
    return genai.Client(api_key=CLE)


def identifier(photos: list[bytes], indice: str | None = None) -> dict:
    """Identifie une plante et rend sa fiche. Leve IAIndisponible en cas
    d'echec, jamais une fiche a moitie inventee."""
    prompt = PROMPT
    if indice:
        prompt += f"\nINDICE DONNE PAR LE PROPRIETAIRE\n{indice}\n"
    return _appel(prompt, _images(photos), SCHEMA_FICHE)


def _action(exc: Exception) -> str:
    """« attendre », « suivant » ou « arret » : que faire de cette erreur ?

    ⚠️ Tous les 429 ne se valent pas, et les confondre coute cher dans les
    deux sens :

    - quota par MINUTE : se rouvre tout seul, l'API dit meme dans combien de
      secondes. Abandonner la est absurde — c'est ce qui faisait echouer un
      diagnostic alors qu'il suffisait d'attendre treize secondes ;
    - quota par JOUR (`PerDay`) : le palier gratuit plafonne a 20 requetes
      par jour et par modele. Reessayer ne fait que retarder l'echec d'une
      minute en mentant sur sa cause — on passe au modele suivant ;
    - `limit: 0` : acces absent, aucune attente ne l'ouvrira, on passe au
      modele suivant.

    L'API annonce un `retryDelay` court meme sur un quota journalier : s'y
    fier seul ferait attendre pour rien. C'est le mot `PerDay` qui tranche.

    ⚠️ Un 503 COUTE une requete du quota du jour (mesure du 2026-09-24), un
    delai depasse probablement aussi ; pour les autres 5xx le cout est
    inconnu. Dans tous les cas, jamais de reprise sur le meme modele, on
    passe au suivant. Un 429, lui, ne coute rien (mesure).
    """
    code = getattr(exc, "code", None)
    texte = str(exc)
    if not isinstance(code, int):
        m = re.match(r"\s*(\d{3})\b", texte)
        code = int(m.group(1)) if m else None
    if code == 429:
        return "suivant" if any(
            m in texte for m in ("PerDay", "limit: 0", "insufficient_quota")) else "attendre"
    if code in (400, 401, 403):
        return "arret"
    return "suivant"


class _ErreurHTTP(RuntimeError):
    def __init__(self, code: int, texte: str):
        super().__init__(texte)
        self.code = code


def _schema_standard(schema: dict) -> dict:
    """Du dialecte de Gemini (`"STRING"`, `nullable`) vers JSON Schema."""
    s = {k: v for k, v in schema.items() if k != "nullable"}
    s["type"] = schema["type"].lower()
    if "properties" in s:
        s["properties"] = {k: _schema_standard(v) for k, v in s["properties"].items()}
    if "items" in s:
        s["items"] = _schema_standard(s["items"])
    if schema.get("nullable"):
        s["type"] = [s["type"], "null"]
        if "enum" in s:
            s["enum"] = [*s["enum"], None]
    return s


def _generer_gemini(modele: str, prompt: str, images: list, schema: dict) -> str:
    from google.genai import types
    config = types.GenerateContentConfig(
        response_mime_type="application/json", response_schema=schema,
        tools=[])                      # coupe les avertissements AFC
    r = _client().models.generate_content(
        model=modele, contents=[prompt, *images], config=config)
    return r.text


def _data_url(image) -> str:
    copie = image.convert("RGB")
    copie.thumbnail((1600, 1600))
    tampon = io.BytesIO()
    copie.save(tampon, format="JPEG", quality=85)
    return "data:image/jpeg;base64," + base64.b64encode(tampon.getvalue()).decode()


def _generer_openai(modele: str, prompt: str, images: list, schema: dict) -> str:
    standard = _schema_standard(schema)
    # Le schema est aussi ecrit dans la consigne : certains services
    # compatibles acceptent `response_format` sans vraiment l'appliquer.
    texte = (f"{prompt}\n\nReponds par un seul objet JSON conforme a ce schema :\n"
             f"{json.dumps(standard, ensure_ascii=False)}")
    contenu = [{"type": "text", "text": texte}]
    contenu += [{"type": "image_url", "image_url": {"url": _data_url(i)}} for i in images]
    r = httpx.post(
        f"{URL or URL_OPENAI}/chat/completions", timeout=DELAI_S,
        headers={"Authorization": f"Bearer {CLE}"} if CLE else {},
        json={"model": modele, "messages": [{"role": "user", "content": contenu}],
              "response_format": {"type": "json_schema", "json_schema": {
                  "name": "reponse", "schema": standard}}})
    if r.status_code != 200:
        attente = r.headers.get("retry-after", "")
        suite = f" retry in {attente}s" if attente.isdigit() else ""
        raise _ErreurHTTP(r.status_code, f"{r.status_code} {r.text[:500]}{suite}")
    return r.json()["choices"][0]["message"]["content"]


def _generer(modele: str, prompt: str, images: list, schema: dict) -> dict:
    """Un appel, quel que soit le service. Une reponse incomplete est une erreur."""
    appel = _generer_openai if FOURNISSEUR == "openai" else _generer_gemini
    brut = (appel(modele, prompt, images, schema) or "").strip()
    brut = re.sub(r"^```(?:json)?\s*|\s*```$", "", brut)
    rendu = json.loads(brut)
    manquants = [c for c in schema.get("required", []) if c not in rendu]
    if manquants:
        raise ValueError(f"champs absents de la reponse : {manquants}")
    return rendu


def _appel(prompt: str, images: list, schema: dict) -> dict:
    """Essaie chaque modele de MODELES et rend la premiere reponse lisible.

    Une seule reprise, et seulement sur un 429 par minute, apres l'attente demandee.
    """
    if not disponible():
        raise IAIndisponible("aucun service d'IA configure")
    derniere = None
    for modele in MODELES:
        for essai in (1, 2):
            try:
                return _generer(modele, prompt, images, schema)
            except Exception as exc:
                derniere = exc
                action = _action(exc)
                log.warning("%s %s (essai %d) : %s", FOURNISSEUR, modele, essai, exc)
                if action == "arret":
                    raise IAIndisponible(f"requete refusee : {exc}") from exc
                if action == "attendre" and essai == 1:
                    time.sleep(_attente(exc, essai))
                    continue
                break
    raise IAIndisponible(f"aucun modele n'a repondu : {derniere}")


def _attente(exc: Exception, essai: int) -> float:
    """Attendre ce que l'API demande plutot qu'un chiffre invente."""
    m = (re.search(r"retry in ([0-9.]+)s", str(exc))
         or re.search(r"retryDelay['\"]?:\s*['\"]?([0-9.]+)s", str(exc)))
    return min(float(m.group(1)) + 1, 30) if m else 5 * essai


# ── Docteur plante ────────────────────────────────────────────────────
#
# Deux temps, et c'est deliberé. Un diagnostic rendu directement sur une
# photo et trois mots de description serait une devinette presentee avec
# aplomb. En posant d'abord des questions, le modele reclame ce qui
# distingue un exces d'eau d'un manque : depuis quand, a quel rythme
# arrose-t-on, quelles feuilles sont touchees. Un mauvais diagnostic sur
# une plante coute des semaines avant qu'on s'apercoive de l'erreur.

SYMPTOMES_CONNUS = ["feuilles-jaunes", "taches", "feuilles-seches", "nouvelles-pousses"]

SCHEMA_QUESTIONS = {
    "type": "OBJECT",
    "properties": {
        "constat": {"type": "STRING"},
        "questions": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "id": {"type": "STRING"},
                    "texte": {"type": "STRING"},
                    "choix": {"type": "ARRAY", "items": {"type": "STRING"}},
                    "pourquoi": {"type": "STRING"},
                },
                "required": ["id", "texte", "choix", "pourquoi"],
            },
        },
    },
    "required": ["constat", "questions"],
}

SCHEMA_DIAGNOSTIC = {
    "type": "OBJECT",
    "properties": {
        "diagnostic": {"type": "STRING"},
        "confiance": {"type": "NUMBER"},
        "gravite": {"type": "STRING", "enum": ["benin", "a-traiter", "urgent"]},
        "explication": {"type": "STRING"},
        "traitement": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "quand": {"type": "STRING", "enum": ["maintenant", "cette-semaine", "ensuite"]},
                    "action": {"type": "STRING"},
                },
                "required": ["quand", "action"],
            },
        },
        "a_surveiller": {"type": "STRING"},
        "autres_pistes": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["diagnostic", "confiance", "gravite", "explication",
                 "traitement", "a_surveiller"],
}


def _contexte(plante: dict | None) -> str:
    """Ce que l'application sait deja, et qu'il serait absurde de demander.

    ⚠️ Ne garder que l'arrosage etait une perte seche : sur une chlorose, la
    date de la derniere fertilisation tranche entre un exces d'eau et un
    substrat epuise — et l'app la connait. Meme chose pour le rempotage.
    On envoie donc TOUS les soins, avec ce que l'espece demande en lumiere
    face a ce qu'elle recoit vraiment : c'est la comparaison des deux qui
    revele un mauvais placement, pas l'une des deux seule.
    """
    if not plante:
        return ""
    besoin = (plante.get("lumiere_besoin") or {}).get("label")
    lignes = [f"- espece : {plante.get('espece')}",
              f"- pot : {plante.get('pot')}",
              f"- emplacement : {plante.get('piece')} · {plante.get('emplacement')}"
              f" — lumiere recue : {plante.get('emplacement_lumiere')}"
              f" / l'espece demande : {besoin}"]
    for s in plante.get("soins", []):
        # ⚠️ « aucun enregistrement » n'est PAS « jamais fait ». L'app est
        # jeune : elle ne connait que ce qu'on y a note. Le modele a deja
        # conclu une fois a « l'absence totale de fertilisation » sur cette
        # seule base — la formulation doit couper court.
        quand = (f"dernier le {s['dernier_le']}" if s.get("dernier_le")
                 else "AUCUN ENREGISTREMENT dans l'app (ne prouve pas que le "
                      "soin n'a jamais ete fait : a demander, pas a supposer)")
        retard = f", en retard de {s['retard_jours']} j" if s.get("retard_jours") else ""
        lignes.append(f"- {s.get('type_label') or s['type']} : tous les "
                      f"{s.get('intervalle_jours')} j, {quand}{retard}")
    if plante.get("notes"):
        lignes.append(f"- notes du proprietaire : {plante['notes']}")
    hist = plante.get("journal") or []
    if hist:
        lignes.append("- journal recent : " + " · ".join(
            f"{e['date']} {e['type_label']}" + (f" ({e['note']})" if e.get("note") else "")
            for e in hist[:6]))
    return "CE QUE L'APPLICATION SAIT DEJA DE CETTE PLANTE\n" + "\n".join(lignes) + "\n"


PROMPT_QUESTIONS = """Quelqu'un pense que sa plante d'interieur va mal. Tu vois
sa ou ses photos et sa description.

NE DIAGNOSTIQUE PAS ENCORE. Pose d'abord les questions qui permettront de
trancher.

La plupart des maux de plantes d'interieur se ressemblent en photo : un exces
d'eau et un manque d'eau donnent tous deux des feuilles molles et jaunissantes,
une brulure de soleil et une carence donnent tous deux des taches claires. Ce
qui les separe n'est presque jamais visible — c'est le rythme d'arrosage, la
date du dernier rempotage, la vitesse d'apparition, l'endroit de la plante
touche en premier.

Pose entre TROIS et CINQ questions, celles qui ecartent le plus d'hypotheses.
Chacune doit avoir :
- `texte` : la question, courte, en francais direct ;
- `choix` : trois a cinq reponses possibles, formulees pour etre choisies d'un
  coup de pouce sur un telephone. Toujours prevoir un choix pour l'ignorance
  ("je ne sais pas", "je n'ai pas remarque") — forcer une reponse fausse vaut
  moins que reconnaitre un trou ;
- `pourquoi` : en une phrase, ce que cette question permet de distinguer. Elle
  s'affiche sous la question et apprend quelque chose au proprietaire.

`constat` : ce que tu observes sur la photo, en deux phrases, sans conclure.

N'invente pas ce que tu ne vois pas. Si la photo est floue ou trop serree pour
juger, dis-le dans `constat` et pose une question sur ce qui manque.

CE QU'UNE PHOTO NE MONTRE PAS
Un terreau fonce n'est PAS un terreau humide : la plupart des terreaux sont
noirs a sec. L'humidite du substrat, la stagnation dans un cache-pot et la
presence de parasites minuscules ne se voient pas sur une photo de telephone.
Ne les affirme jamais dans `constat` — c'est precisement ce qu'il faut
DEMANDER.

REGARDE AUSSI LE PORT, PAS SEULEMENT LES TACHES
Des tiges longues et nues, des entre-noeuds tres espaces, des feuilles petites
pour la longueur de tige : c'est un etiolement, donc un manque de lumiere. Ce
signe-la se lit sur une photo, contrairement aux precedents, et il se rate
facilement quand on ne regarde que les feuilles abimees.

TUTOIE. L'application tutoie partout ("ce que tu observes", "photographie la
plante") : une question qui vouvoie detonne. Ecris "As-tu remarque..." et non
"Avez-vous remarque...". Pas d'emoji."""

PROMPT_DIAGNOSTIC = """Voici la photo d'une plante qui va mal, la description
de son proprietaire, et ses reponses a tes questions. Rends maintenant ton
diagnostic.

Sois honnete sur ton incertitude : `confiance` entre 0 et 1. Un diagnostic
donne avec aplomb sur des indices minces coute des semaines a la plante, parce
qu'on applique le mauvais traitement et qu'on attend qu'il fasse effet.

⚠️ UNE NON-REPONSE N'EST PAS UNE PREUVE
« Je ne sais pas », « je n'ai pas verifie », « je n'ai pas remarque » RETIRENT
un appui a une hypothese — ils ne lui en donnent jamais. Ecrire que l'absence
de verification « renforce » une piste est une faute de raisonnement : ca
transforme un trou dans l'information en argument.

Quand les reponses decisives sont des non-reponses, dis-le et baisse
`confiance` en consequence. Un diagnostic large mais honnete (« probablement
un manque de lumiere, mais l'arrosage n'a pas pu etre etabli ») vaut mieux
qu'un diagnostic precis appuye sur du vide. Ne prescris pas un traitement
contre un parasite que PERSONNE n'a vu : dans ce cas, la premiere action est
d'aller regarder, et le reste attend.

Prefere ce qui se voit a ce qui se suppose. Un etiolement — tiges etirees,
entre-noeuds espaces, feuilles petites — se lit sur la photo, contrairement a
l'humidite du substrat ou aux parasites : s'il est present, il a sa place dans
le diagnostic.

`gravite` : `benin` si la plante s'en remettra seule, `a-traiter` s'il faut
agir dans la semaine, `urgent` si chaque jour compte (pourriture des racines,
infestation active).

`traitement` : des gestes concrets, dans l'ordre, chacun rattache a un moment.
"Arroser moins" ne sert a rien ; "attendre que les 4 premiers centimetres
soient secs avant le prochain arrosage, soit environ dix jours" sert.

`explication` : pourquoi tu penses cela, en deux ou trois phrases, en citant ce
qui, dans les reponses, a pese le plus.

`a_surveiller` : le signe qui dira, dans deux semaines, si le traitement marche
ou s'il faut chercher ailleurs.

`autres_pistes` : les hypotheses que tu n'ecartes pas completement. ⚠️ N'y
laisse RIEN que les reponses viennent d'exclure : proposer « exces de soleil »
a quelqu'un qui vient de repondre « jamais de soleil direct » montre que tu
n'as pas lu sa reponse, et lui fait douter de tout le reste. Une piste qui
survit doit rester compatible avec ce qu'on t'a dit.

Sers-toi de ce que l'application sait : un soin fait a une date connue, ou
tres en retard, est un fait, au meme titre qu'une tache sur une photo.

⚠️ Mais « AUCUN ENREGISTREMENT » n'est pas « jamais fait ». L'application est
recente et ne connait que ce qui y a ete note : un blanc dans son historique
est une ignorance de l'app, pas un oubli du proprietaire. Tu peux dire
« aucune fertilisation enregistree, a confirmer » — jamais « cette plante n'a
jamais ete fertilisee ». Cette nuance change le diagnostic : dans un cas on
sait, dans l'autre on suppose.

Ecris en francais, sans t'adresser au lecteur a la deuxieme personne, sans
emoji, du ton impersonnel des fiches de soin."""


def _ouvrir(octets: bytes):
    """Ouvre une photo en REDRESSANT son orientation EXIF.

    ⚠️ Un iPhone n'a pas de capteur pivotant : il enregistre toujours le meme
    buffer paysage et range la rotation dans une balise EXIF. `Image.open()`
    ne l'applique pas — le modele recevait donc la plante COUCHEE. Invisible
    dans un visualiseur d'images, qui redresse tout seul.

    Ca ne fait pas planter, ca degrade : un diagnostic qui raisonne sur « les
    feuilles du bas » ou « le port » n'a plus de haut ni de bas, et l'etiolement
    (entre-noeuds etires vers le haut) devient illisible.
    """
    from PIL import Image, ImageOps
    return ImageOps.exif_transpose(Image.open(io.BytesIO(octets)))


def _images(photos: list[bytes]) -> list:
    return [_ouvrir(p) for p in photos[:3]]


def questions_docteur(photos: list[bytes], description: str,
                      plante: dict | None = None) -> dict:
    prompt = (f"{PROMPT_QUESTIONS}\n\n{_contexte(plante)}\n"
              f"CE QUE DIT LE PROPRIETAIRE\n{description}\n")
    return _appel(prompt, _images(photos), SCHEMA_QUESTIONS)


def diagnostic(photos: list[bytes], description: str, reponses: list[dict],
               plante: dict | None = None) -> dict:
    echange = "\n".join(f"- {r.get('question')} → {r.get('reponse')}" for r in reponses)
    prompt = (f"{PROMPT_DIAGNOSTIC}\n\n{_contexte(plante)}\n"
              f"CE QUE DIT LE PROPRIETAIRE\n{description}\n\nSES REPONSES\n{echange}\n")
    return _appel(prompt, _images(photos), SCHEMA_DIAGNOSTIC)


# ── Dessin paramétrique ───────────────────────────────────────────────
#
# Le modele ne dessine pas : il choisit des NOMBRES, et c'est illus.js qui
# dessine. Le style est donc coherent par construction, sans quota d'image
# et sans licence tierce. Le plafond est le vocabulaire de primitives :
# fenestrations, raquettes et troncs tresses restent ecrits a la main.

TEINTES_FEUILLE = ["claire", "moyenne", "sombre", "fronde", "panachee",
                   "rouge", "rouge_sombre", "bleutee", "argentee", "pourpre",
                   "lime", "panachee_blanche", "bronze", "rose"]
NERVURES = ["aucune", "sombre", "claire", "rose", "jaune", "argent",
            "pourpre", "blanche"]
TEINTES_POT = ["terre", "creme", "gres", "noir"]

SCHEMA_DESSIN = {
    "type": "OBJECT",
    "properties": {
        "pot": {
            "type": "OBJECT",
            "properties": {
                "teinte": {"type": "STRING", "enum": TEINTES_POT},
                "largeur": {"type": "INTEGER"},
                "hauteur": {"type": "INTEGER"},
            },
            "required": ["teinte", "largeur", "hauteur"],
        },
        "feuilles": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "forme": {"type": "STRING", "enum": ["feuille", "ruban", "disque"]},
                    "angle": {"type": "NUMBER"},
                    "longueur": {"type": "NUMBER"},
                    "largeur": {"type": "NUMBER", "nullable": True},
                    "courbe": {"type": "NUMBER", "nullable": True},
                    "onde": {"type": "NUMBER", "nullable": True},
                    "retombee": {"type": "NUMBER", "nullable": True},
                    "distance": {"type": "NUMBER", "nullable": True},
                    "aplat": {"type": "NUMBER", "nullable": True},
                    "teinte": {"type": "STRING", "enum": TEINTES_FEUILLE},
                    "nervure": {"type": "STRING", "enum": NERVURES},
                    "veines": {"type": "INTEGER", "nullable": True},
                },
                "required": ["forme", "angle", "longueur", "teinte", "nervure"],
            },
        },
    },
    "required": ["pot", "feuilles"],
}

PROMPT_DESSIN = """Tu decris une plante d'interieur sous forme de PARAMETRES de
dessin. Tu ne dessines pas : un moteur vectoriel rendra ces nombres dans un
style fixe, le meme pour toutes les plantes de l'application.

LE CADRE
Le dessin fait 160 de large sur 210 de haut. Le pot est pose en bas, les
feuilles partent d'un point unique juste au-dessus de sa terre, au centre.
Un angle de 0 pointe droit vers le haut, les negatifs vers la gauche, les
positifs vers la droite. Reste entre -80 et 80 : au-dela une feuille rase le
sol. Les longueurs vont de 16 a 108, mais une feuille tres ecartee sera
raccourcie automatiquement pour tenir dans le cadre — inutile de compenser.

LES TROIS FORMES
- `feuille` : un limbe pointu partant de la base. `largeur` est un RAPPORT a
  la longueur : 0,15 pour une lame etroite de sansevieria, 0,35 pour un
  feuillage courant, 0,6 pour une feuille large et ronde. `courbe` de -20 a 20
  fait pencher la pointe. `veines` de 0 a 4 ajoute des nervures laterales.
- `ruban` : une fronde arquee, qui monte puis retombe. `onde` de 0 a 0,4
  ondule le bord — 0,3 pour une fougere frisee, 0 pour une feuille lisse.
  `retombee` de 0 a 0,9 dit a quel point la pointe redescend.
- `disque` : une feuille ronde au bout d'un petiole visible, comme un pilea.
  `longueur` est ici le RAYON du disque (10 a 26) et `distance` la longueur du
  petiole (24 a 78). `aplat` de 0,7 a 1 incline le disque.

CE QUI FAIT QU'UN DESSIN RESSEMBLE A UNE VRAIE PLANTE
- Entre 4 et 9 feuilles. Moins fait maigre, plus fait buisson indistinct.
- Les feuilles ne sont JAMAIS a la meme hauteur : les plus ecartees sont plus
  courtes et plus basses, les centrales plus longues et plus dressees. Une
  plante plie sous son poids.
- Alterne les teintes d'une feuille a l'autre (`claire`, `moyenne`, `sombre`) :
  sans ce contraste les feuilles se confondent et la touffe devient une tache.
- Si la plante a une couleur caracteristique, elle prime sur le vert. Une
  plante ne se reconnait pas a sa silhouette mais a sa couleur : un
  scindapsus argente, un tradescantia pourpre et un pothos lime ont le meme
  port et ne se confondraient jamais.
  `rouge` / `rouge_sombre` feuillage rouge · `pourpre` violet ou revers
  violace · `argentee` marbrures argentees · `bleutee` vert bleute ou glauque
  · `lime` vert-jaune vif · `panachee` marge jaune · `panachee_blanche`
  panachure blanche ou creme · `bronze` cuivre ou brun-rouge · `rose` teinte
  rose ou saumon · `fronde` vert de fougere.
  Nervures assorties : `argent`, `pourpre`, `blanche`, `rose`, `jaune`.
- `nervure` `sombre` convient a presque tout ; `rose` pour les nervures
  colorees, `claire` pour une raie pale centrale, `aucune` pour une
  succulente.

DEUX EXEMPLES, pour le vocabulaire attendu

Fougere nid d'oiseau — rosette de frondes larges, ondulees, retombantes :
{"pot":{"teinte":"creme","largeur":28,"hauteur":40},"feuilles":[
 {"forme":"ruban","angle":-74,"longueur":64,"largeur":0.34,"onde":0.3,"retombee":0.55,"teinte":"fronde","nervure":"sombre"},
 {"forme":"ruban","angle":74,"longueur":66,"largeur":0.34,"onde":0.3,"retombee":0.55,"teinte":"moyenne","nervure":"sombre"},
 {"forme":"ruban","angle":-46,"longueur":78,"largeur":0.32,"onde":0.28,"retombee":0.32,"teinte":"moyenne","nervure":"sombre"},
 {"forme":"ruban","angle":46,"longueur":80,"largeur":0.32,"onde":0.28,"retombee":0.32,"teinte":"fronde","nervure":"sombre"},
 {"forme":"ruban","angle":-16,"longueur":92,"largeur":0.30,"onde":0.26,"retombee":0.12,"teinte":"claire","nervure":"sombre"},
 {"forme":"ruban","angle":16,"longueur":90,"largeur":0.30,"onde":0.26,"retombee":0.12,"teinte":"moyenne","nervure":"sombre"}]}

Sansevieria — touffe de lames dressees a marge jaune :
{"pot":{"teinte":"noir","largeur":26,"hauteur":44},"feuilles":[
 {"forme":"feuille","angle":-34,"longueur":74,"largeur":0.17,"courbe":-4,"teinte":"panachee","nervure":"jaune"},
 {"forme":"feuille","angle":-18,"longueur":92,"largeur":0.16,"teinte":"panachee","nervure":"jaune"},
 {"forme":"feuille","angle":-4,"longueur":102,"largeur":0.15,"teinte":"claire","nervure":"jaune"},
 {"forme":"feuille","angle":10,"longueur":96,"largeur":0.16,"teinte":"panachee","nervure":"jaune"},
 {"forme":"feuille","angle":26,"longueur":80,"largeur":0.17,"courbe":4,"teinte":"moyenne","nervure":"jaune"}]}

Ne melange pas les formes sans raison : une plante a un port, et un seul."""


def parametres_dessin(description: str, photos: list[bytes] | None = None) -> dict:
    """Rend les parametres de dessin d'une espece. Les photos, si elles sont
    fournies, ancrent les valeurs dans ce qu'on voit plutot que dans la seule
    memoire du modele."""
    contenu = [f"{PROMPT_DESSIN}\n\nLA PLANTE A DECRIRE\n{description}\n"]
    if photos:
        contenu += _images(photos)
    return _appel(contenu[0], contenu[1:], SCHEMA_DESSIN)


# ── Fiches en lot, sans photo ─────────────────────────────────────────
#
# Pour garnir la bibliotheque d'especes qu'on pourrait acquerir. Sans photo,
# le modele ne peut pas juger d'une silhouette particuliere : on ne lui
# demande donc PAS de parametres de dessin, seulement la silhouette de repli
# la plus proche. Les parametres viendront le jour ou la plante est
# photographiee — c'est la photo qui les rend justes.

SCHEMA_LOT = {
    "type": "OBJECT",
    "properties": {"fiches": {"type": "ARRAY", "items": SCHEMA_FICHE}},
    "required": ["fiches"],
}


def fiches_par_nom(noms: list[str]) -> list[dict]:
    """Redige une fiche complete pour chaque nom donne."""
    liste = "\n".join(f"- {n}" for n in noms)
    prompt = (f"{PROMPT}\n\nTu ne recois PAS de photo cette fois. Redige une fiche "
              f"pour chacune des especes ci-dessous, dans l'ordre, en te fondant sur "
              f"ce que tu sais de l'espece type. Mets `confiance` a 1 et laisse "
              f"`alternatives`, `pot_diametre_cm` et `pot_matiere` vides : il n'y a "
              f"pas de specimen a observer.\n\nLES ESPECES\n{liste}\n")
    return _appel(prompt, [], SCHEMA_LOT)["fiches"]
