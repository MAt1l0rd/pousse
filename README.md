# Pousse

Tells you which plant needs what today. Pousse keeps your indoor plants in one place and works out the watering dates from the species, the pot, the light and the season. You host it yourself, and your data stays with you.

![Three screens of Pousse: what to do today, one plant up close, and the plants of each room](app.webp)

*My own plants, in made-up rooms. The app is in French.*

## Let an AI set it up

No need to know how to code. Give this message to an AI agent that can run commands on your computer, such as Claude Code or Codex:

```text
Set up https://github.com/MAt1l0rd/pousse on my computer.
Read AGENTS.md in that project first and follow it. I am not a programmer.
```

It asks before installing anything, and leaves passwords and keys to you.

## Try it in one minute

No server, no key, seven example plants. You need Python 3.

```bash
git clone https://github.com/MAt1l0rd/pousse.git
cd pousse/web
python3 -m http.server 8000
```

Open <http://localhost:8000/?mock>.

<img src="demo.webp" width="300" alt="Scrolling through the plants, opening one, then swiping to the next">

## Use it for real

With Docker, the app comes back by itself after a restart:

```bash
docker compose up -d --build
```

Without Docker, you need [uv](https://docs.astral.sh/uv/):

```bash
uv run --no-dev uvicorn api.main:app --port 8084
```

Open <http://localhost:8084>. Your plants are listed in `seed.yaml`: replace the examples with yours, then restart.

**There is no login.** Pousse only answers on your own computer by default. To reach it from your phone, set `POUSSE_ADRESSE` to an address on a private network, never a public one.

## Plug in your AI key

Everything works without AI except two features: adding a plant from a photo, and the plant doctor. For those, bring your own key. Create a file named `.env` next to `compose.yml`. Without Docker, also add `--env-file .env` after `uv run`:

| Service | What to write in `.env` |
|---|---|
| Google Gemini | `POUSSE_AI_KEY=your-key` |
| OpenAI | `POUSSE_AI_PROVIDER=openai`<br>`POUSSE_AI_KEY=your-key`<br>`POUSSE_AI_MODELS=model-name` |
| Any compatible service, or a model on your machine | The same, plus `POUSSE_AI_URL=https://address/v1` |

The model must accept images. The key stays on the server and never reaches the browser. Your photos do go to the service you choose, and it may charge you: Pousse stops at 30 requests an hour.

I use it with Gemini. The other path is tested against a simulated service only, so tell me what breaks.

## How it works

```mermaid
flowchart LR
  A[Species sheet] --> B[Pot, light, season] --> C[Next date] --> D[Today's list] --> E[What you did] --> F[Your own rhythm]
```

1. **Reference.** Each species has a watering interval for one reference pot in average light.
2. **Correct.** The engine adjusts it for your pot, your window and the season.
3. **Learn.** Once you have logged enough waterings, your real rhythm takes over.
4. **Remind.** One optional notification a day, through [ntfy](https://ntfy.sh).

| Folder | What it does |
|---|---|
| `api/moteur.py` | The date engine: no database, no network |
| `api/ia.py` | The only file that talks to an AI service |
| `api/main.py`, `api/db.py` | The server and its SQLite database |
| `web/` | The app: plain JavaScript, no build step |
| `seed.yaml` | Species sheets and example plants |

## Make it yours

Fork it, change it, open a pull request. Good first steps: add a species to `seed.yaml`, translate the screens, or add an AI service in `api/ia.py`. Routes are listed in [docs/api.md](docs/api.md).

```bash
uv run pytest
uv run ruff check
```

Many species sheets were drafted by an AI model, then checked for plausible values. Read them before trusting them with a rare plant.

The idea is inspired by existing plant-care apps. Pousse is not affiliated with any of them.

MIT licence. The heading font, Cormorant Garamond, is under the [SIL Open Font License](https://openfontlicense.org).
