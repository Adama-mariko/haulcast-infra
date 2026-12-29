import { DurableObject } from 'cloudflare:workers'

const PORT = 8080
/** Long enough to keep the forecast cache between two searches of a visit. */
const SLEEP_AFTER_MS = 10 * 60 * 1000
const START_TIMEOUT_MS = 60_000

interface Secrets {
  DJANGO_SECRET_KEY: string
  /** Optional paid Open-Meteo plan. */
  OPEN_METEO_API_KEY?: string
  OPEN_METEO_URL?: string
}

/** Runs Django in a container: started by the first request, stopped when nobody uses it. */
export class Backend extends DurableObject<Env & Secrets> {
  private starting?: Promise<void>

  constructor(ctx: DurableObjectState, env: Env & Secrets) {
    super(ctx, env)
    const container = ctx.container
    if (container?.running) void ctx.blockConcurrencyWhile(() => container.setInactivityTimeout(SLEEP_AFTER_MS))
  }

  async fetch(request: Request): Promise<Response> {
    this.starting ??= this.start().finally(() => (this.starting = undefined))
    await this.starting

    const url = new URL(request.url)
    url.protocol = 'http:'
    url.host = 'container'
    const forwarded = new Request(url, request)
    forwarded.headers.delete('host')
    return this.ctx.container!.getTcpPort(PORT).fetch(forwarded)
  }

  private async start() {
    const container = this.ctx.container!
    if (!container.running) {
      const { DJANGO_SECRET_KEY, OPEN_METEO_API_KEY, OPEN_METEO_URL } = this.env
      container.start({
        image: container.images.django,
        instance: 'basic',
        enableInternet: true,
        env: {
          DJANGO_SECRET_KEY,
          DJANGO_ALLOWED_HOSTS: 'container',
          ...(OPEN_METEO_API_KEY && { OPEN_METEO_API_KEY }),
          ...(OPEN_METEO_URL && { OPEN_METEO_URL }),
        },
      })
      this.ctx.waitUntil(container.monitor().catch((error: unknown) => console.error('Django stopped:', error)))
    }
    await container.setInactivityTimeout(SLEEP_AFTER_MS)

    const deadline = Date.now() + START_TIMEOUT_MS
    while (Date.now() < deadline) {
      try {
        const response = await container.getTcpPort(PORT).fetch('http://container/api/health', { signal: AbortSignal.timeout(2000) })
        await response.body?.cancel()
        if (response.ok) return
      } catch {
        // Django is not listening yet.
      }
      await scheduler.wait(200)
    }
    throw new Error('Django did not start in time')
  }
}

export default {
  async fetch(request, env) {
    const headers = new Headers(request.headers)
    // Django limits requests per visitor. Overwritten, so a visitor cannot choose this address.
    headers.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') ?? 'unknown')
    try {
      // One container, near US drivers, so every visitor shares the same forecast cache.
      const backend = env.BACKEND.getByName('main', { locationHint: 'enam' })
      return await backend.fetch(new Request(request, { headers }))
    } catch (error) {
      console.error(error)
      return Response.json({ code: 'network', message: 'The server is starting. Try again in a few seconds.' }, { status: 503 })
    }
  },
} satisfies ExportedHandler<Env>
