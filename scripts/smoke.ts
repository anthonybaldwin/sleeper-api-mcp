import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const LEAGUE_ID = "1383225688680583168";
const binary = process.argv[2] ?? "./sleeper-mcp";

function assertTool(result: { isError?: boolean; content?: unknown; structuredContent?: unknown }, label: string) {
  if (result.isError) {
    throw new Error(`${label} failed: ${JSON.stringify(result.content)}`);
  }
  if (!result.structuredContent || typeof result.structuredContent !== "object") {
    throw new Error(`${label} did not return structuredContent`);
  }
  return result.structuredContent as Record<string, unknown>;
}

const stdio = new Client({ name: "sleeper-smoke", version: "2.0.0" }, { versionNegotiation: { mode: "auto" } });
await stdio.connect(new StdioClientTransport({ command: binary, stderr: "pipe" }));
try {
  const listed = await stdio.listTools();
  if (!listed.tools.some((tool) => tool.name === "get_current_week")) {
    throw new Error("stdio server did not list get_current_week");
  }

  const state = assertTool(await stdio.callTool({ name: "get_current_week", arguments: {} }), "get_current_week");
  if (typeof state.week !== "number" || typeof state.season !== "string") {
    throw new Error(`unexpected NFL state: ${JSON.stringify(state)}`);
  }
  console.error(`nfl state season=${state.season} week=${state.week} type=${state.season_type}`);

  const league = assertTool(
    await stdio.callTool({ name: "get_league_info", arguments: { league_id: LEAGUE_ID } }),
    "get_league_info",
  );
  if (league.league_id !== LEAGUE_ID || typeof league.name !== "string") {
    throw new Error(`unexpected league: ${JSON.stringify({ league_id: league.league_id, name: league.name })}`);
  }
  console.error(`league ${league.name} status=${league.status}`);

  const stats = assertTool(
    await stdio.callTool({
      name: "get_player_stats",
      arguments: { player_id: "4046", season: "2025", week: 1 },
    }),
    "get_player_stats",
  );
  const weekStats = (stats.stats ?? stats) as Record<string, unknown>;
  if (typeof weekStats.pts_ppr !== "number" && typeof (stats.stats as Record<string, unknown> | undefined)?.pts_ppr !== "number") {
    throw new Error(`week 1 stats missing pts_ppr: ${JSON.stringify(stats).slice(0, 300)}`);
  }
  console.error("player 4046 week 1 stats ok");

  const projections = assertTool(
    await stdio.callTool({
      name: "get_weekly_projections",
      arguments: { season: "2026", week: 14, position: "QB" },
    }),
    "get_weekly_projections",
  );
  const rows = projections.projections as Array<Record<string, unknown>> | undefined;
  if (!rows?.length || typeof rows[0]?.pts_ppr !== "number") {
    throw new Error("weekly projections did not return scored quarterbacks");
  }
  console.error(`projections top QB ${rows[0].name} pts_ppr=${rows[0].pts_ppr}`);

  const schedule = assertTool(
    await stdio.callTool({ name: "get_nfl_schedule", arguments: { season: "2026", week: 14 } }),
    "get_nfl_schedule",
  );
  const games = schedule.games as unknown[] | undefined;
  if (!games?.length) throw new Error("schedule week 14 was empty");
  console.error(`schedule week 14 games=${games.length}`);
} finally {
  await stdio.close();
}

const port = 8765 + Math.floor(Math.random() * 1000);
const httpProc = Bun.spawn([binary, "--http"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
  stdout: "ignore",
  stderr: "pipe",
});

const endpoint = `http://127.0.0.1:${port}/mcp`;
try {
  const ready = await waitForServer(endpoint);
  if (!ready) throw new Error(`HTTP server did not listen on ${endpoint}`);

  const blocked = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      origin: "https://evil.example",
      host: "127.0.0.1",
    },
    body: "{}",
  });
  if (blocked.status !== 403) {
    throw new Error(`expected origin rejection 403, got ${blocked.status}`);
  }
  console.error("http origin rejection ok");

  const http = new Client({ name: "sleeper-http-smoke", version: "2.0.0" }, { versionNegotiation: { mode: "auto" } });
  await http.connect(new StreamableHTTPClientTransport(new URL(endpoint)));
  try {
    const state = assertTool(await http.callTool({ name: "get_current_week", arguments: {} }), "http get_current_week");
    if (typeof state.season !== "string") throw new Error("http tool returned no season");
    console.error(`http transport season=${state.season}`);
  } finally {
    await http.close();
  }
} finally {
  httpProc.kill();
  await httpProc.exited;
}

console.error("smoke ok");

async function waitForServer(url: string): Promise<boolean> {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const response = await fetch(url, { method: "GET" });
      if (response.status < 500) return true;
    } catch {
      // process still starting
    }
    await Bun.sleep(100);
  }
  return false;
}
