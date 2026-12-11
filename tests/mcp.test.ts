import { describe, expect, test } from "bun:test";
import { Client, InMemoryTransport, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { SleeperMCPServer } from "../src/index.ts";

async function listOver(client: Client) {
  const { tools } = await client.listTools();
  return tools;
}

describe("MCP tool definitions", () => {
  test("2026-07-28 handler advertises schemas, annotations, and structured output", async () => {
    const handler = createMcpHandler(() => new SleeperMCPServer().createServer());
    const client = new Client(
      { name: "sleeper-test", version: "1.0.0" },
      { versionNegotiation: { mode: "auto" } },
    );
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL("http://test.local/mcp"), {
        fetch: (url, init) => handler.fetch(new Request(String(url), init)),
      }));

      const tools = await listOver(client);
      const names = tools.map((tool) => tool.name);
      expect(names).toContain("get_current_week");
      expect(names).toContain("get_nfl_schedule");
      expect(names).toContain("get_player_stats");
      expect(names.filter((name) => name === "get_current_week")).toHaveLength(1);

      const week = tools.find((tool) => tool.name === "get_current_week");
      expect(week?.annotations?.readOnlyHint).toBe(true);
      expect(week?.annotations?.destructiveHint).toBe(false);
      expect(week?.annotations?.openWorldHint).toBe(true);
      expect(week?.outputSchema).toMatchObject({ type: "object" });
      expect(week?.inputSchema).toMatchObject({ type: "object" });

      const missingLeague = await client.callTool({ name: "get_league_info", arguments: {} });
      expect(missingLeague.isError).toBe(true);
    } finally {
      await client.close();
      await handler.close();
    }
  });

  test("legacy in-memory client can list the same tools", async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const server = new SleeperMCPServer().createServer();
    const client = new Client({ name: "sleeper-legacy", version: "1.0.0" });
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const tools = await listOver(client);
      expect(tools.length).toBeGreaterThan(25);
      expect(tools.some((tool) => tool.name === "preview_matchup")).toBe(true);
    } finally {
      await client.close();
      await server.close();
    }
  });
});
