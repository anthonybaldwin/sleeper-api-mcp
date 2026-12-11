# Changelog

## 2.0.0

MCP server update for the 2026-07-28 protocol and the current Sleeper responses. No release is published by this change.

### MCP

- Replaced `@modelcontextprotocol/sdk` 1.x (`Server`, `StdioServerTransport`, raw JSON Schemas) with `@modelcontextprotocol/server` 2.5 (`McpServer.registerTool`, Zod input and output schemas, `serveStdio`).
- Every tool is read-only (`readOnlyHint`, `destructiveHint: false`, `idempotentHint`, `openWorldHint`) and returns `structuredContent` checked against an output schema. `get_current_week` advertises the NFL state fields.
- Errors from the tool, including schema validation failures, set `isError`.
- stdio remains the default. `--http` (or `MCP_TRANSPORT=http`) serves Streamable HTTP through `createMcpHandler`, with Host and Origin checks. The old HTTP+SSE transport is not implemented. Legacy 2025 clients still work on both transports.
- Dropped the startup check that blocked every tool when no user was configured, and the reference to `compose.yaml`, which is not in the repo. Tools that need a configured league still say so.

### Sleeper API

- `get_player_stats` no longer calls `/v1/stats/nfl/player/{id}`. That path ignores the id and returns every player's stats. It now calls `api.sleeper.com/stats/nfl/player/{id}` with `grouping=week` or `grouping=season`. Bye weeks come back as no stats for that week.
- Weekly projections use `api.sleeper.com/projections/nfl/{season}/{week}` with `order_by=pts_ppr|pts_half_ppr|pts_std`. Values such as `ppr` and `half_ppr` are accepted by Sleeper and then ignored, which left the list unsorted. Rows with no fantasy-point projection are dropped. Names come from the projection payload, so this tool does not download `/players/nfl`.
- `preview_matchup` reads `scoring_settings` off the league object and scores projections with those weights, including K and DEF. A missing league field no longer throws.
- `optimize_lineup` and `suggest_waiver_pickups` use that same weekly projection map instead of hardcoded scores or one request per player.
- Matchup points prefer `custom_points` when a commissioner has set an override.
- Playoff bracket objects include `t1_from`, `t2_from`, and `p`. Before the bracket exists the API returns `null`; the tools return `[]`.
- `get_user` returns a clear error for an unknown user (the API responds `200` with `null`) and omits account fields such as email, phone, and token.
- `get_user_leagues` returns a short card per league. The full league, including scoring settings, stays on `get_league_info`, because a user in hundreds of leagues exceeds the 1MB tool result limit.
- Team labels prefer `metadata.team_name`. Empty starter slots (`"0"`) are shown as empty.
- Added `get_nfl_schedule` for `https://api.sleeper.app/schedule/nfl/regular/{season}`.
- `/players/nfl` is refreshed every 24 hours. Requests share one rate limiter that spaces parallel calls, and non-2xx responses throw.
- Flex-only and superflex leagues, which have no named QB/RB/WR/TE slots, still get waiver needs.

### Tooling

- `bun test` covers scoring, team labels, and both the current and legacy MCP handshakes.
- `bun run smoke` starts the server over stdio and Streamable HTTP and calls the live API.
- Release workflow uploads binaries to the tag that was pushed, via `softprops/action-gh-release`, instead of attaching them to the previous latest release. Actions are checkout v7, upload-artifact v7, download-artifact v8.
- Dependabot watches the `bun` and `github-actions` ecosystems as one grouped PR each. The Docker ecosystem entry is gone (there is no Dockerfile).
