# Arvindhraj R K, portfolio

A light, one-page portfolio with a contact form and a private admin page.

- `frontend`: React and TypeScript, built with Vite
- `backend`: FastAPI with SQLite (or Postgres, if `DATABASE_URL` is set)

## Run it

In PowerShell, from this folder:

1. `.\start.ps1 -Password` the first time. It asks you to choose an admin password.
2. `.\start.ps1` after that.

The site is at http://localhost:8002 and the admin page at http://localhost:8002/admin.

## Change it

- Projects: sign in at `/admin` to add, edit, hide or reorder them. Messages from the contact form are there too.
- Name, intro, skills, email and phone: `frontend/src/Home.tsx`, then run `start.ps1` again.
- Charts, 3D models and pictures: the `figure` of each project in `backend/app/projects.json`, matched by title, then restart. Its text only fills an empty database.
- 3D models: `frontend/src/scenes.ts`. Pictures: `frontend/public/papers`.

## Test it

From `backend`: `uv pip install --python .venv\Scripts\python.exe -r requirements-dev.txt`, then `.venv\Scripts\python.exe -m pytest tests`

## GitHub Pages

Every push to `main` publishes the site to https://arvindhraj56-hue.github.io/arvindhraj-portfolio/. In the repository, Settings, Pages, Source must be set to "GitHub Actions".

GitHub Pages cannot run Python, so that version has no admin page or inbox. Its projects come straight from `backend/app/projects.json`, and its contact form opens the visitor's email app.

## Put the full version online

The host must run Python. Build the frontend (`npm ci`, `npm run build`), then start this from `backend`:
`uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips='*'`

Set `DATABASE_URL` to a Postgres database if the host clears its disk, or messages will be lost.
