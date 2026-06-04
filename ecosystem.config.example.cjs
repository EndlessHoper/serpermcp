// Example pm2 config for running serper-mcp as a long-lived remote HTTP server.
// Copy to a private location (outside git), fill in secrets, then:
//   pm2 start ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: "serper-mcp",
      script: "dist/index.js",
      cwd: "/absolute/path/to/serpermcp",
      env: {
        SERPER_API_KEY: "your_serper_api_key",
        MCP_TRANSPORT: "http",
        // Bind to a Tailscale IP for tailnet-only access, or 127.0.0.1 behind a
        // reverse proxy, or 0.0.0.0 to expose on all interfaces (then firewall!).
        HOST: "127.0.0.1",
        PORT: "8731",
        MCP_PATH: "/mcp",
        // Generate with: openssl rand -hex 32
        MCP_AUTH_TOKEN: "change_me",
      },
    },
  ],
};
