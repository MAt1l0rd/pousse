# L'API de Pousse

L'interface (`web/`) et le serveur (`api/`) ne se parlent que par ces routes.
Documentation générée par le serveur : `http://localhost:8084/docs`.

Trois règles pour qui modifie l'interface :

1. **Aucune ressource distante** : ni CDN, ni police, ni image chargée d'Internet. L'app doit marcher sur un réseau privé.
2. **Tout texte venu de l'API s'insère avec `textContent`**, jamais `innerHTML`.
3. **Tout `fetch` a une limite de temps et vérifie `res.ok`.**

## Lecture

### `GET /api/today`
```json
{ "date": "2026-08-31", "saison": "ete",
  "items": [ { "id": "3:arrosage", "plante_id": 3, "plante": "Fittonia rouge",
               "espece": "Fittonia albivenis", "piece": "Salon",
               "photo": "/photos/fittonia.JPG",
               "type": "arrosage", "type_label": "Arroser",
               "due_le": "2026-08-30", "retard_jours": 1,
               "comment": "Environ 350 ml. Substrat toujours légèrement humide…" } ] }
```
`retard_jours` vaut 0 si c'est dû aujourd'hui. `items` vide = rien à faire.
Trié du plus en retard au moins en retard.

### `GET /api/plantes`
```json
[ { "id": 3, "nom": "Fittonia rouge", "espece": "Fittonia albivenis",
    "piece": "Salon", "emplacement": "Rebord de fenêtre",
    "photo": "/photos/fittonia.JPG",
    "prochain": { "type": "arrosage", "type_label": "Arroser",
                  "due_le": "2026-09-03", "dans_jours": 3, "retard_jours": 0 } } ]
```
`prochain` peut être `null`. `dans_jours` et `retard_jours` ne sont jamais non nuls
tous les deux.

### `GET /api/plantes/{id}`
```json
{ "id": 3, "nom": "Fittonia rouge", "espece": "Fittonia albivenis",
  "nom_fr": "Fittonia (plante mosaïque)", "photo": "/photos/fittonia.JPG",
  "piece": "Salon", "emplacement": "Rebord de fenêtre",
  "emplacement_lumiere": "Forte (soleil direct)",
  "pot": "Plastique 10 cm",
  "lumiere_badge": "☀️ Moyenne à vive · 🚫 soleil direct",
  "lumiere_texte": "Lumière moyenne à vive indirecte, JAMAIS de soleil direct…",
  "arrosage_comment": "Environ 350 ml…",
  "toxique_animaux": false, "notes": null,
  "soins": [ { "type": "arrosage", "type_label": "Arroser",
               "intervalle_jours": 3,
               "calcul": [ {"libelle": "base espèce", "valeur": "4 j"},
                           {"libelle": "pot 10 cm",   "valeur": "×0,75"},
                           {"libelle": "forte lumière","valeur": "×0,85"} ],
               "dernier_le": "2026-08-31", "due_le": "2026-09-03",
               "dans_jours": 3, "retard_jours": 0,
               "comment": "…" } ],
  "historique": [ { "type": "arrosage", "type_label": "Arroser",
                    "date": "2026-08-31", "note": null } ] }
```

**`lumiere_badge` est nouveau et voulu compact** — c'est le raccourci visuel
(☀️☀️☀️ plein soleil · ☀️☀️ vive · ☀️ moyenne · 🌘 faible tolérée · 🚫 pas de
soleil direct). `lumiere_texte` reste la prose. Afficher l'un, l'autre ou les deux.

**`calcul` doit s'afficher comme une multiplication lisible** — c'est une exigence
de design, pas un extra : `4 j de base × 0,75 pot 10 cm × 0,85 forte lumière = 3 jours`.
Un chiffre qu'on peut contester est un chiffre qu'on garde.

### `GET /api/plantes/{id}/journal?limite=100` · `GET /api/journal?limite=50`
```json
[ { "id": 42, "plante_id": 3, "plante": "Fittonia rouge",
    "type": "arrosage", "type_label": "Arroser", "date": "2026-08-20",
    "note": "un peu sec", "hauteur_cm": 32.5, "nouvelles_feuilles": 2,
    "photo": "/journal-photos/42.jpg" } ]
```
Du plus récent au plus ancien. `note`, `hauteur_cm`, `nouvelles_feuilles` et
`photo` sont **tous facultatifs et souvent `null`** — c'est le cas courant, pas
l'exception. L'interface doit être agréable quand une entrée n'a rien d'autre
qu'un type et une date.

### `GET /api/badges`
Un résumé court, pour un tableau de bord externe.

---

## Écriture

### `POST /api/soin` — journaliser un soin
```json
{ "plante_id": 3, "type": "arrosage",
  "date": "2026-08-20", "note": "…", "hauteur_cm": 32.5, "nouvelles_feuilles": 2 }
```
→ `{ "ok": true, "id": 42 }`

**Seuls `plante_id` et `type` sont requis.** Sans `date`, c'est aujourd'hui. Une
date future est refusée (400) : on journalise ce qui a été fait.

Types : `arrosage`, `fertilisation`, `rotation`, `nettoyage`, `rempotage`, et
**`observation`** — ce dernier se journalise mais ne se planifie jamais. Il sert à
noter une mesure ou une remarque sans prétendre qu'un soin a été rendu.

### `POST /api/soin/{id}/photo` — attacher une photo
`multipart/form-data`, champ **`fichier`**. Max 15 Mo, redimensionnée à 1200 px
côté serveur. → `{ "ok": true, "photo": "/journal-photos/42.jpg" }`

Deux appels : d'abord `POST /api/soin` pour obtenir l'`id`, puis l'upload.

### `PATCH /api/soin/{id}` — corriger
Champs acceptés : `date`, `note`, `hauteur_cm`, `nouvelles_feuilles`, `type`.
Seuls ceux fournis changent. → `{ "ok": true }`

### `DELETE /api/soin/{id}` — supprimer
Efface l'entrée et sa photo. → `{ "ok": true }`

### `POST /api/soins/tout-fait` — tout marquer fait
**Aucun corps.** N'ajoute jamais de paramètre `Body()` côté client ni serveur :
les boutons d'action ntfy envoient un POST sans `Content-Type`, et FastAPI
répondrait 422 sans que rien ne s'affiche sur le téléphone. → `{ "ok": true, "faits": 3 }`

---

## Erreurs

`400` requête invalide · `404` plante ou entrée inconnue · `413` photo trop lourde.
Le corps est `{"detail": "..."}`. Afficher un état d'erreur lisible, jamais une
page blanche.
