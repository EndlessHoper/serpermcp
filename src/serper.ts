/**
 * Thin client over the Serper APIs.
 *
 * - Google endpoints (search/news/images/places/scholar/videos) live under
 *   https://google.serper.dev/<type>
 * - The scrape endpoint lives under https://scrape.serper.dev
 *
 * All requests authenticate with the `X-API-KEY` header.
 */

const GOOGLE_BASE = "https://google.serper.dev";
const SCRAPE_URL = "https://scrape.serper.dev";

export class SerperError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "SerperError";
  }
}

function apiKey(): string {
  const key = process.env.SERPER_API_KEY;
  if (!key) {
    throw new SerperError(
      "SERPER_API_KEY is not set. Get a key at https://serper.dev and pass it as an environment variable."
    );
  }
  return key;
}

async function post<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new SerperError(
      `Serper request to ${url} failed: ${res.status} ${res.statusText}${
        text ? ` — ${text.slice(0, 500)}` : ""
      }`,
      res.status
    );
  }

  return (await res.json()) as T;
}

export interface SearchOptions {
  q: string;
  /** Country code, e.g. "us", "gb", "al". */
  gl?: string;
  /** UI language, e.g. "en". */
  hl?: string;
  /** Geographic location string, e.g. "New York, United States". */
  location?: string;
  /** Number of results to return. */
  num?: number;
  /** Pagination page (1-based). */
  page?: number;
  /** Time-based search filter, e.g. "qdr:w" (past week), "qdr:m" (past month). */
  tbs?: string;
}

type SearchType =
  | "search"
  | "news"
  | "images"
  | "places"
  | "scholar"
  | "videos";

export async function googleSearch(
  type: SearchType,
  opts: SearchOptions
): Promise<unknown> {
  const body: Record<string, unknown> = { q: opts.q };
  if (opts.gl) body.gl = opts.gl;
  if (opts.hl) body.hl = opts.hl;
  if (opts.location) body.location = opts.location;
  if (opts.num != null) body.num = opts.num;
  if (opts.page != null) body.page = opts.page;
  if (opts.tbs) body.tbs = opts.tbs;
  return post(`${GOOGLE_BASE}/${type}`, body);
}

export interface ScrapeResult {
  text?: string;
  markdown?: string;
  metadata?: Record<string, unknown>;
  credits?: number;
}

export async function scrape(
  url: string,
  includeMarkdown = false
): Promise<ScrapeResult> {
  return post<ScrapeResult>(SCRAPE_URL, {
    url,
    includeMarkdown,
  });
}
