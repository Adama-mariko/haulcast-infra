# SafeHaul deployment

One Cloudflare Worker serves the React build and sends `/api/*` to Django, which runs in a
[container](https://developers.cloudflare.com/containers/).

```
Browser -> Worker -> /        React files
                  -> /api/*   Container (Gunicorn and Django)
```

Part of SafeHaul, weather-aware truck routing. Start with [safehaul-web](https://github.com/Adama-mariko/safehaul-web), which presents the project.
The API is in [safehaul-api](https://github.com/Adama-mariko/safehaul-api).

## Folders

The configuration expects the three repositories side by side, under these names:

```bash
git clone https://github.com/Adama-mariko/safehaul-api.git backend
git clone https://github.com/Adama-mariko/safehaul-web.git frontend
git clone https://github.com/Adama-mariko/safehaul-infra.git cloudflare
```

## Deploy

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
- `wrangler dev` cannot run containers on Windows. There, run Django and Vite as in [safehaul-web](https://github.com/Adama-mariko/safehaul-web#run), and test the image
  with `docker build --platform linux/amd64 ../backend`.
