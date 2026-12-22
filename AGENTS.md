# Setup guide for AI agents

You are helping someone install Pousse, a house-plant journal with a French interface. Goal: the app is open in their browser, with their own plants in it. The [README](README.md) explains the project.

## Rules

- The person may know nothing about code. Speak their language, avoid jargon, and give one step at a time.
- Do the work yourself. Only leave them what you cannot do: signing in, pasting a secret, clicking in a window.
- Before installing a program, say what it is and why, then wait for a yes. Never use administrator rights.
- If a step fails, read the error and fix the cause. Do not go on as if it had worked.
- Check each result yourself before saying it works.
- If you cannot run commands on their computer, say so, then give them one command at a time and ask what they see.
- **Never ask for an API key in the chat, and never open or print `.env` once it holds one.**
- The app has no password. Never set `POUSSE_ADRESSE` or `--host` to `0.0.0.0` or to a public address.

## 1. Get the tools

Only [uv](https://docs.astral.sh/uv/) is needed. It downloads the right Python by itself. Check with `uv --version`. If it is missing, after a yes:

- macOS or Linux: `curl -LsSf https://astral.sh/uv/install.sh | sh`
- Windows (PowerShell): `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"`

If `uv` is still not found, open a new terminal, or use its full path: `~/.local/bin/uv`.

## 2. Get the project

Skip this if you are already in the project folder. Put it somewhere easy to find, such as the Documents folder.

- With git: `git clone https://github.com/MAt1l0rd/pousse.git`
- Without git: download and unzip <https://github.com/MAt1l0rd/pousse/archive/refs/heads/main.zip>. The folder is then named `pousse-main`.

Run every command below from that folder.

## 3. Start it

```bash
uv run --no-dev uvicorn api.main:app --port 8084
```

This command keeps running, so start it in the background. The first start downloads the dependencies.

**Check:** <http://localhost:8084/api/health> answers `"ok": true` and `"plantes"` above 0. Then open <http://localhost:8084> for them. If the port is taken, choose another one, such as `--port 8085`.

If Docker is already installed and running, `docker compose up -d --build` is better: the app then restarts with Docker. Do not install Docker just for this. Use one way or the other, because each keeps its own data.

## 4. Put in their plants

The first plants are examples. Ask for theirs in plain words: which plant, which room, how far from which window, pot size and material, last watering. Then edit the end of `seed.yaml`:

- `emplacements`: one entry per spot. `orientation` is `nord`, `sud`, `est` or `ouest`; `distance_m` is the distance to the window.
- `plantes`: one entry per plant. `espece` must be a key that exists under `especes`, `emplacement` a key from `emplacements`. `pot_matiere` is `terre_cuite`, `plastique`, `ceramique`, `metal` or `suspendu`. `arrose_il_y_a` is the number of days since the last watering.

`portrait` is optional and only used by the examples. Leave it out: a new plant shows a drawing until the person adds a photo with a transparent background, in the app, under *Modifier*.

Remove the examples and give each new plant a new `cle`. Keep at least one plant in the list. If a species is missing, add it by copying the closest one, and tell them its values are your estimate.

Stop the app and start it again. **Check:** `/api/health` counts the right number of plants. A plant with an unknown species is skipped.

## 5. AI key, optional

Everything works without it, except adding a plant from a photo and the plant doctor. Ask whether they want those two. If so, tell them their photos will go to the service they choose, and that it may charge them.

1. Create a file named `.env` in the project folder, containing only `POUSSE_AI_KEY=`. For a service other than Google Gemini, see the table in the README.
2. Send them to the page where they create a key. For Gemini: <https://aistudio.google.com/apikey>.
3. Open `.env` in their text editor. They paste the key after the `=` and save.
4. Restart. Without Docker, add the file to the command: `uv run --no-dev --env-file .env uvicorn api.main:app --port 8084`.

**Check:** <http://localhost:8084/api/ia/etat> answers `"disponible": true`. This only proves that a key is present. The first photo proves that it works.

## 6. Before you leave

Tell them, in a few lines:

- the address of the app, and that it stops when the computer shuts down (without Docker);
- how to start it again. Offer to create a small file they can double-click;
- where their data is: `data/pousse.db`, or a Docker volume. `docker compose down -v` erases that volume.

## Changing the code

Run `uv run pytest` and `uv run ruff check`. Comments and messages are in French. Only `api/ia.py` talks to an AI service.
