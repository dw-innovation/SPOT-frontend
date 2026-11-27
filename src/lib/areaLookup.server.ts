// Area lookups go through the app's server (FE22): the browser called
// Nominatim itself, with the full outlines, no limit and no identification.
// Here every lookup is cached (1 hour, 500 names), the app waits at least a
// second between two calls to Nominatim (its usage policy), and it says who
// it is in the User-Agent.

type Env = Record<string, string | undefined>;

export const nominatimUrl = (env: Env = process.env) =>
  env.NOMINATIM_API?.trim() || env.NEXT_PUBLIC_NOMINATIM_API?.trim() || "";

export const USER_AGENT = "spot-frontend/1.0 (+https://findthatspot.io)";
const CACHE_MS = 60 * 60_000;
const CACHE_SIZE = 500;
export const MIN_GAP_MS = 1_000;
export const MAX_QUERY_CHARS = 300;

const cache = new Map<string, { at: number; body: unknown }>();
let lastCall = 0;
let queue: Promise<void> = Promise.resolve();

/** Waits until a second has passed since the last call to Nominatim (per server instance). */
const takeTurn = (now: () => number, sleep: (ms: number) => Promise<void>) => {
  const turn = queue.then(async () => {
    const wait = lastCall + MIN_GAP_MS - now();
    if (wait > 0) await sleep(wait);
    lastCall = now();
  });
  queue = turn.catch(() => undefined);
  return turn;
};

export class AreaLookupError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** Nominatim's answer for an area name (outlines and address details), cached. */
export const lookupAreas = async (
  q: string,
  {
    env = process.env,
    now = Date.now,
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  }: { env?: Env; now?: () => number; sleep?: (ms: number) => Promise<void> } = {}
): Promise<unknown> => {
  const name = q.trim();
  if (!name || name.length > MAX_QUERY_CHARS) throw new AreaLookupError("badQuery", 400);
  const base = nominatimUrl(env);
  if (!base) throw new AreaLookupError("geocoderNotConfigured", 503);

  const key = name.toLowerCase();
  const hit = cache.get(key);
  if (hit && now() - hit.at < CACHE_MS) return hit.body;

  await takeTurn(now, sleep);
  const params = new URLSearchParams({
    q: name,
    format: "json",
    polygon_geojson: "1",
    "accept-language": "en",
    addressdetails: "1",
  });
  const response = await fetch(`${base}?${params}`, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new AreaLookupError("geocoderFailed", 502);
  const body = await response.json();

  cache.set(key, { at: now(), body });
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  return body;
};

/** For tests. */
export const resetAreaLookupForTests = () => {
  cache.clear();
  lastCall = 0;
  queue = Promise.resolve();
};
