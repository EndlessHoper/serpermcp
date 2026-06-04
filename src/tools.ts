import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { googleSearch, scrape, SerperError } from "./serper.js";

/** Shared geo/locale/pagination knobs accepted by the Google search endpoints. */
const searchShape = {
  q: z.string().describe("The search query."),
  gl: z
    .string()
    .optional()
    .describe('Two-letter country code for results, e.g. "us", "gb", "de".'),
  hl: z.string().optional().describe('UI language code, e.g. "en", "es".'),
  location: z
    .string()
    .optional()
    .describe('Geographic location string, e.g. "New York, United States".'),
  num: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Number of results to return (default 10)."),
  page: z.number().int().min(1).optional().describe("Page number (1-based)."),
  tbs: z
    .string()
    .optional()
    .describe(
      'Time filter, e.g. "qdr:h" (past hour), "qdr:d" (day), "qdr:w" (week), "qdr:m" (month), "qdr:y" (year).'
    ),
};

function jsonResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(err: unknown) {
  const message =
    err instanceof SerperError
      ? err.message
      : err instanceof Error
      ? err.message
      : String(err);
  return {
    isError: true,
    content: [{ type: "text" as const, text: `Error: ${message}` }],
  };
}

export function registerTools(server: McpServer): void {
  // ---- Generic Google search -------------------------------------------------
  server.registerTool(
    "google_search",
    {
      title: "Google Search",
      description:
        "Search Google via Serper and return organic results, answer boxes, knowledge graph, and related questions. Use for general web research and finding authoritative pages.",
      inputSchema: searchShape,
    },
    async (args) => {
      try {
        return jsonResult(await googleSearch("search", args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // ---- News ------------------------------------------------------------------
  server.registerTool(
    "news_search",
    {
      title: "Google News Search",
      description:
        "Search Google News via Serper for recent articles with titles, sources, dates, and links. Use for current events and time-sensitive topics.",
      inputSchema: searchShape,
    },
    async (args) => {
      try {
        return jsonResult(await googleSearch("news", args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // ---- Images ----------------------------------------------------------------
  server.registerTool(
    "image_search",
    {
      title: "Google Image Search",
      description:
        "Search Google Images via Serper and return image URLs with source pages and dimensions.",
      inputSchema: searchShape,
    },
    async (args) => {
      try {
        return jsonResult(await googleSearch("images", args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // ---- Places ----------------------------------------------------------------
  server.registerTool(
    "places_search",
    {
      title: "Google Places Search",
      description:
        "Search Google Maps / Places via Serper for local businesses with addresses, ratings, and coordinates.",
      inputSchema: searchShape,
    },
    async (args) => {
      try {
        return jsonResult(await googleSearch("places", args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // ---- Scholar ---------------------------------------------------------------
  server.registerTool(
    "scholar_search",
    {
      title: "Google Scholar Search",
      description:
        "Search Google Scholar via Serper for academic papers with titles, authors, publication info, and citation counts.",
      inputSchema: searchShape,
    },
    async (args) => {
      try {
        return jsonResult(await googleSearch("scholar", args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // ---- Scrape ----------------------------------------------------------------
  server.registerTool(
    "scrape_url",
    {
      title: "Scrape Webpage",
      description:
        "Fetch the readable content of any URL via Serper's scraper. Returns extracted text plus page metadata, and optionally Markdown. Handles JS-heavy and login-walled-ish pages (incl. Reddit) better than a plain fetch.",
      inputSchema: {
        url: z.string().url().describe("The absolute URL to scrape."),
        includeMarkdown: z
          .boolean()
          .optional()
          .describe("Also return a Markdown rendering of the page (default false)."),
      },
    },
    async ({ url, includeMarkdown }) => {
      try {
        return jsonResult(await scrape(url, includeMarkdown ?? false));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // ---- Reddit thread discovery ----------------------------------------------
  server.registerTool(
    "reddit_search",
    {
      title: "Search Reddit Threads",
      description:
        "Find Reddit threads relevant to a query. Restricts a Google search to reddit.com and returns thread titles, URLs, snippets, and dates. Pair each result URL with reddit_thread to read the full discussion.",
      inputSchema: {
        q: z.string().describe("What to look for on Reddit."),
        subreddit: z
          .string()
          .optional()
          .describe('Limit to a single subreddit, e.g. "buildapc" (no "r/").'),
        gl: z.string().optional().describe('Country code, e.g. "us".'),
        num: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Number of threads to return (default 10)."),
        tbs: z
          .string()
          .optional()
          .describe('Time filter, e.g. "qdr:m" for the past month.'),
      },
    },
    async ({ q, subreddit, gl, num, tbs }) => {
      try {
        const site = subreddit
          ? `site:reddit.com/r/${subreddit}`
          : "site:reddit.com";
        const data = (await googleSearch("search", {
          q: `${q} ${site}`,
          gl,
          num,
          tbs,
        })) as { organic?: unknown[] };
        // Surface a compact thread list alongside the raw payload.
        const threads = (data.organic ?? []).map((o) => {
          const r = o as Record<string, unknown>;
          return {
            title: r.title,
            url: r.link,
            snippet: r.snippet,
            date: r.date,
          };
        });
        return jsonResult({ threads, raw: data });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // ---- Reddit thread content -------------------------------------------------
  server.registerTool(
    "reddit_thread",
    {
      title: "Read Reddit Thread",
      description:
        "Fetch the full content of a Reddit thread — the original post plus comments with authors, timestamps, and scores — by scraping its URL. Use after reddit_search, or with any reddit.com thread URL.",
      inputSchema: {
        url: z
          .string()
          .url()
          .describe("A reddit.com thread (comments) URL."),
        includeMarkdown: z
          .boolean()
          .optional()
          .describe("Also return a Markdown rendering (default false)."),
      },
    },
    async ({ url, includeMarkdown }) => {
      try {
        if (!/reddit\.com/i.test(url)) {
          return errorResult(
            new SerperError("URL does not look like a reddit.com link.")
          );
        }
        return jsonResult(await scrape(url, includeMarkdown ?? false));
      } catch (err) {
        return errorResult(err);
      }
    }
  );
}
