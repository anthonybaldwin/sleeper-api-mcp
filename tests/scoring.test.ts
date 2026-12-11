import { describe, expect, test } from "bun:test";
import {
  asArray,
  matchupPoints,
  projectionOrderKey,
  projectionQuery,
  rosterPointsFor,
  scoreStats,
  teamLabel,
} from "../src/index.ts";

describe("projection ordering", () => {
  test("uses the stat keys the projections endpoint actually sorts by", () => {
    expect(projectionOrderKey({ rec: 1 })).toBe("pts_ppr");
    expect(projectionOrderKey({ rec: 0.5 })).toBe("pts_half_ppr");
    expect(projectionOrderKey({ rec: 0 })).toBe("pts_std");
    expect(projectionOrderKey({})).toBe("pts_ppr");
  });

  test("repeats position[] and sets order_by", () => {
    const query = projectionQuery(["QB", "RB"], "pts_half_ppr");
    const params = new URLSearchParams(query);
    expect(params.get("season_type")).toBe("regular");
    expect(params.get("order_by")).toBe("pts_half_ppr");
    expect(params.getAll("position[]")).toEqual(["QB", "RB"]);
  });
});

describe("scoreStats", () => {
  test("scores a league by multiplying stats by scoring_settings", () => {
    const points = scoreStats(
      { pass_yd: 250, pass_td: 2, rec: 0 },
      { pass_yd: 0.04, pass_td: 4, rec: 1 },
    );
    expect(points).toBe(18);
  });

  test("falls back to the precomputed total when no scoring keys match", () => {
    expect(scoreStats({ pts_half_ppr: 12.5, adp_dd_ppr: 1000 }, { rec: 0.5 })).toBe(12.5);
    expect(scoreStats({ adp_dd_ppr: 1000 }, { rec: 1 })).toBe(0);
  });
});

describe("roster and matchup helpers", () => {
  test("uses a commissioner override when custom_points is set", () => {
    expect(matchupPoints({ points: 10, custom_points: 4.5 })).toBe(4.5);
    expect(matchupPoints({ points: 10, custom_points: null })).toBe(10);
    expect(matchupPoints({ points: 0, custom_points: null })).toBe(0);
  });

  test("joins fpts and fpts_decimal as hundredths", () => {
    expect(rosterPointsFor({ fpts: 83, fpts_decimal: 10 })).toBe(83.1);
    expect(rosterPointsFor({ fpts: 83, fpts_decimal: 1 })).toBe(83.01);
    expect(rosterPointsFor(undefined)).toBe(0);
  });

  test("prefers a team nickname over the display name", () => {
    expect(teamLabel({
      display_name: "Alex",
      username: "alex",
      metadata: { team_name: "16 Personnel" },
    })).toBe("16 Personnel");
    expect(teamLabel({ display_name: "Alex", username: "alex", metadata: null })).toBe("Alex");
    expect(teamLabel(null, "Roster 3")).toBe("Roster 3");
  });

  test("turns a null list into an empty array", () => {
    expect(asArray(null)).toEqual([]);
    expect(asArray(undefined)).toEqual([]);
    expect(asArray([1])).toEqual([1]);
  });
});
