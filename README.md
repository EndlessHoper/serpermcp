# serper-mcp

A [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server that
hosts the **[Serper](https://serper.dev) Google Search API** as a set of tools
for AI agents.

Point any MCP-capable agent (Claude Code, Claude Desktop, Cursor, your own
[Agent SDK](https://docs.anthropic.com) app, etc.) at this server and it gains
the ability to **search Google, News, Images, Places, and Scholar; scrape any
webpage to clean text/Markdown; and — as a first-class workflow — discover and
read Reddit threads including their comments.**

It runs two ways:

- **stdio** — the agent spawns the process locally (classic MCP).
- **HTTP (remote)** — run it once on a server and let many agents connect over
  HTTPS with a bearer token. A live remote deployment runs on a Hetzner VPS,
  exposed over HTTPS via Tailscale Funnel.

---

## Why this exists

Agents are only as good as their access to the open web. Serper gives fast,
cheap, structured Google results and a robust page scraper behind a single API
key. This server wraps that API in well-described MCP tools so an agent can:

1. **Find** the right pages (web / news / scholar / local).
2. **Read** them in full (the scraper handles JS-heavy and Reddit pages that a
   naive `fetch` chokes on).
3. Do the above for **Reddit specifically**, which is where a lot of real,
   opinionated human knowledge lives.

### Reddit reliability — verified

Before shipping, the Reddit workflow was tested against live data:

- **Discovery works.** `reddit_search` reliably surfaces relevant threads for
  both natural queries ("is the steam deck worth it") and `site:`-style
  queries, with titles, URLs, snippets, and dates.
- **Content extraction works.** `reddit_thread` returns the full original post
  **and the comment tree** — comment bodies, usernames, timestamps, and scores
  (e.g. `↑1`) — typically 5k–15k characters of clean text per thread, with an
  optional Markdown rendering.

So the answer to "can it reliably find Reddit threads *and* get their content?"
is **yes**.

---

## Tools

| Tool | What it does |
|------|--------------|
| `google_search` | Organic Google results, answer boxes, knowledge graph, related questions. |
| `news_search` | Recent news articles (title, source, date, link). |
| `image_search` | Image results with source pages and dimensions. |
| `places_search` | Local businesses with addresses, ratings, coordinates. |
| `scholar_search` | Academic papers with authors, publication info, citations. |
| `scrape_url` | Readable text + metadata (and optional Markdown) for any URL. |
| `reddit_search` | Find Reddit threads for a query (optionally scoped to a subreddit). |
| `reddit_thread` | Read a Reddit thread in full — post + comments. |

Most search tools accept `gl` (country), `hl` (language), `location`, `num`,
`page`, and `tbs` (time filter, e.g. `qdr:w` for the past week).

---

## Quick start (local / stdio)

```bash
git clone https://github.com/EndlessHoper/serpermcp.git
cd serpermcp
npm install
npm run build
```

Get a key at [serper.dev](https://serper.dev), then add the server to your MCP
client. For **Claude Code**:

```bash
claude mcp add serper \
  --env SERPER_API_KEY=your_key_here \
  -- node /absolute/path/to/serpermcp/dist/index.js
```

For **Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "serper": {
      "command": "node",
      "args": ["/absolute/path/to/serpermcp/dist/index.js"],
      "env": { "SERPER_API_KEY": "your_key_here" }
    }
  }
}
```

---

## Remote / HTTP mode

Run it as a long-lived HTTP server and connect many agents to it:

```bash
SERPER_API_KEY=your_key \
MCP_TRANSPORT=http \
PORT=8731 \
MCP_AUTH_TOKEN=$(openssl rand -hex 32) \
node dist/index.js
```

- JSON-RPC endpoint: `POST /mcp` (Streamable HTTP transport).
- Health check: `GET /health`.
- When `MCP_AUTH_TOKEN` is set, clients must send
  `Authorization: Bearer <token>`.

Connect a client to the remote URL, e.g. Claude Code:

```bash
claude mcp add --transport http serper-remote https://YOUR_HOST/mcp \
  --header "Authorization: Bearer YOUR_TOKEN"
```

### How the live deployment is wired

The reference deployment runs on a Hetzner VPS:

- The server listens on `127.0.0.1:8731` (never exposed directly).
- It's kept alive by **pm2** (survives reboots).
- **Tailscale Funnel** terminates TLS and proxies the public HTTPS URL to the
  local port — no extra reverse proxy or open inbound firewall ports required.
- A random `MCP_AUTH_TOKEN` gates every request.

### Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `SERPER_API_KEY` | _(required)_ | Your Serper API key. |
| `MCP_TRANSPORT` | `stdio` | `stdio` or `http`. |
| `HOST` | `127.0.0.1` | HTTP bind address. |
| `PORT` | `8731` | HTTP port. |
| `MCP_PATH` | `/mcp` | JSON-RPC endpoint path. |
| `MCP_AUTH_TOKEN` | _(unset)_ | Optional bearer token for HTTP mode. |

---

## Development

```bash
npm run dev    # tsc --watch
npm run build  # compile to dist/
npm start      # run the built server
```

## License

MIT
