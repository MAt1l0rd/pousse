"""Push ntfy — best effort, jamais bloquant.

Publie en JSON plutot qu'en en-tetes HTTP : les en-tetes ntfy doivent etre en
latin-1, ce qui obligerait a translitterer accents et emoji. Le corps JSON est
en UTF-8, le probleme n'existe pas.
"""

from __future__ import annotations

import logging
import os

import httpx

log = logging.getLogger("pousse.ntfy")

SERVEUR = os.environ.get("POUSSE_NTFY_SERVER", "https://ntfy.sh").rstrip("/")
SUJET = os.environ.get("POUSSE_NTFY_TOPIC", "").strip()
URL_PUBLIQUE = os.environ.get("POUSSE_URL_PUBLIQUE", "http://localhost:8084").rstrip("/")


async def publier(titre: str, message: str, avec_actions: bool = True) -> bool:
    if not SUJET:
        log.warning("ntfy non configure (POUSSE_NTFY_TOPIC vide) : %s — %s", titre, message)
        return False

    corps: dict = {"topic": SUJET, "title": titre, "message": message, "tags": ["seedling"]}

    if avec_actions:
        # Une seule action, `view` : elle ne fait qu'ouvrir une URL, tous les
        # clients ntfy la gerent. L'ancienne action `http` « Tout fait »
        # marquait tout arrose d'un coup — retiree : un rappel invite a
        # regarder la terre, pas a valider a l'aveugle.
        corps["actions"] = [{"action": "view", "label": "Ouvrir", "url": f"{URL_PUBLIQUE}/"}]

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.post(SERVEUR, json=corps)
            r.raise_for_status()
        return True
    except Exception as exc:  # une notif perdue ne doit pas tuer la boucle
        log.warning("echec ntfy : %s", exc)
        return False
