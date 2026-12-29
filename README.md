# HaulCast deployment

One Cloudflare Worker serves the React build and sends `/api/*` to Django, which runs in a
[container](https://developers.cloudflare.com/containers/).

```
Browser -> Worker -> /        React files
                  -> /api/*   Container (Gunicorn and Django)
```

Live at https://haulcast.dmsmariko.workers.dev.

Part of HaulCast, weather-aware truck routing. Start with [haulcast-web](https://github.com/Adama-mariko/haulcast-web), which presents the project.
The API is in [haulcast-api](https://github.com/Adama-mariko/haulcast-api).

## Folders

The configuration expects the three repositories side by side, under these names:

```bash
git clone https://github.com/Adama-mariko/haulcast-api.git backend
git clone https://github.com/Adama-mariko/haulcast-web.git frontend
git clone https://github.com/Adama-mariko/haulcast-infra.git cloudflare
```

## Automatic deploy

A merge to `main` in any of the three repositories runs its checks, then
[deploy.yaml](.github/workflows/deploy.yaml) publishes the latest `main` of all three.

Each repository needs two Actions secrets:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`: a token made from the "Edit Cloudflare Workers" template, plus the account permission
  Containers: Edit

## Deploy by hand

Needs the Workers Paid plan and Docker running.

The first time:

```bash
cd frontend && npm install
cd ../cloudflare && npm install
python -c "import secrets; print('DJANGO_SECRET_KEY=' + secrets.token_urlsafe(50))" > .secrets
npx wrangler login
npm run deploy -- --secrets-file .secrets
```

`.secrets` stays out of Git. The container can take several minutes to answer after the first deploy. Later,
`npm run deploy` is enough.

Optional secrets for a paid Open-Meteo plan: `OPEN_METEO_API_KEY`, and
`OPEN_METEO_URL=https://customer-api.open-meteo.com/v1/forecast`.

## Good to know

- One container serves everyone, so all visitors share the forecast cache. It sleeps after 10 minutes without requests,
  and its cache is lost. The page wakes it up on load, which takes a few seconds.
- `wrangler dev` cannot run containers on Windows. There, run Django and Vite as in [haulcast-web](https://github.com/Adama-mariko/haulcast-web#run), and test the image
  with `docker build --platform linux/amd64 ../backend`.
