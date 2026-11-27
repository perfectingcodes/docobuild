import { setTimeout as sleep } from 'node:timers/promises';

// Startup backfills fan out requests. Pace those requests below the connector's
// per-repl limit, and honor 429 responses rather than failing server startup.
export function createConnectorTransport(request, {
  wait = sleep, now = Date.now, startupIntervalMs = 200, maxRetries = 4,
} = {}) {
  let starting = true;
  let queue = Promise.resolve();
  let lastStart = -Infinity;
  async function startRequest(args) {
    const turn = queue.then(async () => {
      if (starting) {
        const delay = Math.max(0, lastStart + startupIntervalMs - now());
        if (delay) await wait(delay);
        lastStart = now();
      }
      return { pending: request(...args) };
    });
    queue = turn.catch(() => {});
    return turn;
  }
  async function transport(...args) {
    for (let attempt = 0; ; attempt++) {
      const { pending } = await startRequest(args);
      const response = await pending;
      if (response.status !== 429 || attempt >= maxRetries) return response;
      const header = response.headers.get('retry-after');
      const seconds = header == null ? NaN : Number(header);
      const advisedMs = Number.isFinite(seconds)
        ? seconds * 1000 : Date.parse(header) - now();
      const delay = Math.min(30000, Math.max(
        1000 * 2 ** attempt, Number.isFinite(advisedMs) ? advisedMs : 0,
      ));
      await response.body?.cancel();
      console.warn(`Stripe connector rate limited; retrying in ${delay}ms`);
      await wait(delay);
    }
  }
  transport.finishStartup = () => { starting = false; };
  return transport;
}
