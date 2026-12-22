"""Le protocole « compatible OpenAI », contre un vrai serveur HTTP local.

Aucun appel ne sort de la machine : le faux service ecoute sur 127.0.0.1.
"""

import io
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from PIL import Image

from api import ia

SCHEMA = {"type": "OBJECT", "required": ["nom"], "properties": {
    "nom": {"type": "STRING"},
    "pot": {"type": "STRING", "nullable": True, "enum": ["plastique"]}}}


def _reponse(texte):
    return 200, {"choices": [{"message": {"content": texte}}]}, {}


@pytest.fixture
def service(monkeypatch):
    recues, a_rendre = [], []

    class Faux(BaseHTTPRequestHandler):
        def do_POST(self):
            corps = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            recues.append((self.path, self.headers.get("Authorization"), corps))
            code, rendu, entetes = a_rendre.pop(0)
            self.send_response(code)
            for nom, valeur in entetes.items():
                self.send_header(nom, valeur)
            self.end_headers()
            self.wfile.write(json.dumps(rendu).encode())

        def log_message(self, *_):
            pass

    serveur = HTTPServer(("127.0.0.1", 0), Faux)
    threading.Thread(target=serveur.serve_forever, daemon=True).start()
    monkeypatch.setattr(ia, "FOURNISSEUR", "openai")
    monkeypatch.setattr(ia, "URL", f"http://127.0.0.1:{serveur.server_port}/v1")
    monkeypatch.setattr(ia, "CLE", "cle-de-test")
    monkeypatch.setattr(ia, "MODELES", ["a", "b"])
    yield recues, a_rendre
    serveur.shutdown()
    serveur.server_close()


def _photo():
    tampon = io.BytesIO()
    Image.new("RGB", (20, 10), "green").save(tampon, format="PNG")
    return tampon.getvalue()


def test_la_photo_la_cle_et_le_schema_partent(service):
    recues, a_rendre = service
    a_rendre.append(_reponse('{"nom": "Pilea"}'))
    assert ia._appel("Quelle plante ?", ia._images([_photo()]), SCHEMA) == {"nom": "Pilea"}
    chemin, autorisation, corps = recues[0]
    assert (chemin, autorisation) == ("/v1/chat/completions", "Bearer cle-de-test")
    texte, image = corps["messages"][0]["content"]
    assert texte["text"].startswith("Quelle plante ?")
    assert image["image_url"]["url"].startswith("data:image/jpeg;base64,")
    schema = corps["response_format"]["json_schema"]["schema"]
    assert schema["type"] == "object"
    assert schema["properties"]["pot"] == {"type": ["string", "null"],
                                           "enum": ["plastique", None]}


def test_identifier_traverse_le_service(service):
    _, a_rendre = service
    fiche = dict.fromkeys(ia.SCHEMA_FICHE["required"], "x")
    a_rendre.append(_reponse(json.dumps(fiche)))
    assert ia.identifier([_photo()], indice="feuilles rondes") == fiche


def test_un_json_entre_balises_est_lu(service):
    _, a_rendre = service
    a_rendre.append(_reponse('```json\n{"nom": "Pilea"}\n```'))
    assert ia._appel("p", [], SCHEMA) == {"nom": "Pilea"}


def test_une_reponse_incomplete_passe_au_modele_suivant(service):
    recues, a_rendre = service
    a_rendre += [_reponse('{"autre": 1}'), _reponse('{"nom": "Pilea"}')]
    assert ia._appel("p", [], SCHEMA) == {"nom": "Pilea"}
    assert [r[2]["model"] for r in recues] == ["a", "b"]


def test_un_429_attend_le_delai_demande(service, monkeypatch):
    recues, a_rendre = service
    pauses = []
    monkeypatch.setattr(ia.time, "sleep", pauses.append)
    a_rendre += [(429, {"error": "rate limit"}, {"Retry-After": "2"}),
                 _reponse('{"nom": "Pilea"}')]
    assert ia._appel("p", [], SCHEMA) == {"nom": "Pilea"}
    assert [r[2]["model"] for r in recues] == ["a", "a"]
    assert pauses == [3.0]


def test_une_cle_refusee_arrete_tout(service):
    recues, a_rendre = service
    a_rendre.append((401, {"error": "invalid key"}, {}))
    with pytest.raises(ia.IAIndisponible):
        ia._appel("p", [], SCHEMA)
    assert len(recues) == 1


def test_un_modele_local_marche_sans_cle(service, monkeypatch):
    recues, a_rendre = service
    monkeypatch.setattr(ia, "CLE", "")
    a_rendre.append(_reponse('{"nom": "Pilea"}'))
    assert ia.disponible()
    ia._appel("p", [], SCHEMA)
    assert recues[0][1] is None


def test_sans_modele_choisi_l_ia_reste_eteinte(monkeypatch):
    monkeypatch.setattr(ia, "FOURNISSEUR", "openai")
    monkeypatch.setattr(ia, "CLE", "cle-de-test")
    monkeypatch.setattr(ia, "MODELES", [])
    assert not ia.disponible()
