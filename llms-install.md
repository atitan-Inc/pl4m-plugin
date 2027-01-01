# Installing the pl4m MCP server

pl4m is a remote MCP server at `https://app.pl4m.com/mcp`. There is nothing to
clone, nothing to install for the server itself, and no API key.

## Cline

1. Open **MCP Servers** and go to the **Remote Servers** tab.
2. Fill in:
   - **Server Name**: `pl4m`
   - **Server URL**: `https://app.pl4m.com/mcp`
   - **Transport Type**: `Streamable HTTP`
3. Click **Add Server**.
4. Sign in when asked. The server uses OAuth; you sign in at app.pl4m.com
   with a code or link sent to your email.
5. Check that the server's tools list shows the pl4m tools.

## Other agents

- **Hermes** 1.1.2 or newer: `hermes plugins install atitan-Inc/pl4m-plugin --enable`,
  then `hermes mcp add pl4m --url https://app.pl4m.com/mcp --auth oauth`.
  `npm install -g @pl4m/cli` lets Hermes show pages in its window, and the person
  turns on **Platform** there ([README](README.md#hermes)).
- **Gemini CLI**: `gemini extensions install https://github.com/atitan-Inc/pl4m-plugin`,
  then `/mcp auth pl4m` inside Gemini CLI.
- **OpenClaw**:
  `openclaw mcp set pl4m '{"url":"https://app.pl4m.com/mcp","transport":"streamable-http","auth":"oauth"}'`,
  then `openclaw mcp login pl4m`.
- **OpenCode**: `opencode mcp add pl4m --url https://app.pl4m.com/mcp --global`,
  then `opencode mcp auth pl4m`.

Each sign-in command opens a page in the browser. The person signs in there.
More agents are in the [README](README.md#other-agents).
