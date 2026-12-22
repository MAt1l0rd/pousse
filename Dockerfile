# Version exacte : `3.13-slim` changeait sous nos pieds a chaque reconstruction.
FROM python:3.13.18-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependances d'abord, depuis le verrou : memes versions et memes empreintes
# qu'en local. Regenerer apres `uv lock` :
#   uv export --no-dev --format requirements-txt --no-emit-project -o requirements.txt
COPY requirements.txt ./
RUN pip install --no-cache-dir --require-hashes -r requirements.txt

COPY api/ ./api/
COPY web/ ./web/
COPY seed.yaml ./

# ⭐ Empreinte de version sur chaque import de module.
#
# `Cache-Control: no-cache` protege les deploiements a venir, mais il ne peut
# rien pour ce qu'un navigateur a mis en cache AVANT de l'avoir vu : il garde
# alors les modules par fraicheur heuristique, parfois des jours, et le
# deploiement passe inapercu. Une URL qu'il n'a jamais vue, elle, ne peut pas
# etre en cache. On tamponne donc a la CONSTRUCTION, pas dans les sources :
# le depot reste propre et chaque build produit des URL neuves.
ARG VERSION=dev
# ⚠️ La FEUILLE DE STYLE aussi. Oubliee au premier jet : les modules
# arrivaient frais et le CSS restait perime, donc le balisage neuf tombait
# sans regles — les soleils de la jauge se sont affiches en points noirs, le
# `fill` par defaut d'un SVG. Tamponner un graphe de modules ne sert a rien
# si la feuille qui les habille, elle, reste en cache.
RUN find web \( -name "*.js" -o -name "*.html" \) -print \
  | xargs sed -i -E "s|(from '[^']*\.js)'|\1?v=${VERSION}'|g; \
                     s|(import\('[^']*\.js)'\)|\1?v=${VERSION}')|g; \
                     s|(rel=\"modulepreload\" href=\"[^\"]*\.js)\"|\1?v=${VERSION}\"|g; \
                     s|src=\"app\.js\"|src=\"app.js?v=${VERSION}\"|g; \
                     s|href=\"styles\.css\"|href=\"styles.css?v=${VERSION}\"|g; \
                     s|href=\"manifest\.webmanifest\"|href=\"manifest.webmanifest?v=${VERSION}\"|g"

# Compile a la construction : au demarrage, le serveur n'a plus a le faire, et
# l'utilisateur non privilegie n'a pas besoin d'ecrire dans /app.
RUN python -m compileall -q api

ENV POUSSE_DB=/data/pousse.db
RUN mkdir -p /data && chown 1000:1000 /data
VOLUME /data

# Pas root : une faille dans Pillow ou dans le serveur ne donne alors que les
# droits de l'uid 1000, proprietaire de data/.
USER 1000:1000

EXPOSE 8084
CMD ["uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8084"]
