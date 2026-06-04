#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { registerTools } from "./tools.js";

const NAME = "serper-mcp";
const VERSION = "0.1.0";

function buildServer(): McpServer {
  const server = new McpServer({ name: NAME, version: VERSION });
  registerTools(server);
  return server;
}

async function runStdio(): Promise<void> {
  const server = buildServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stdio servers must not write to stdout; log to stderr only.
  process.stderr.write(`${NAME} v${VERSION} running on stdio\n`);
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c as Buffer));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve(undefined);
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function unauthorized(res: ServerResponse): void {
  res.writeHead(401, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Unauthorized" },
      id: null,
    })
  );
}

async function runHttp(): Promise<void> {
  const port = Number(process.env.PORT ?? 8731);
  const host = process.env.HOST ?? "127.0.0.1";
  const authToken = process.env.MCP_AUTH_TOKEN; // optional bearer gate
  const path = process.env.MCP_PATH ?? "/mcp";

  const httpServer = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

      // Lightweight health check for the reverse proxy / uptime monitors.
      if (url.pathname === "/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "ok", name: NAME, version: VERSION }));
        return;
      }

      if (url.pathname !== path) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Not found" }));
        return;
      }

      // Bearer-token auth (when MCP_AUTH_TOKEN is configured).
      if (authToken) {
        const header = req.headers.authorization ?? "";
        const provided = header.replace(/^Bearer\s+/i, "");
        if (provided !== authToken) {
          unauthorized(res);
          return;
        }
      }

      // Stateless: a fresh server + transport per request avoids cross-request
      // state and request-id collisions. Perfect for a pure tool server.
      const server = buildServer();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      res.on("close", () => {
        transport.close();
        server.close();
      });
      await server.connect(transport);

      const body = req.method === "POST" ? await readBody(req) : undefined;
      await transport.handleRequest(req, res, body);
    } catch (err) {
      process.stderr.write(`request error: ${String(err)}\n`);
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32603, message: "Internal server error" },
            id: null,
          })
        );
      }
    }
  });

  httpServer.listen(port, host, () => {
    process.stderr.write(
      `${NAME} v${VERSION} listening on http://${host}:${port}${path} ` +
        `(auth: ${authToken ? "on" : "off"})\n`
    );
  });
}

const transport = (process.env.MCP_TRANSPORT ?? "stdio").toLowerCase();
const useHttp =
  transport === "http" || process.argv.includes("--http");

(useHttp ? runHttp() : runStdio()).catch((err) => {
  process.stderr.write(`fatal: ${String(err)}\n`);
  process.exit(1);
});
