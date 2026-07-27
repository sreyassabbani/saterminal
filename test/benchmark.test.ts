import { describe, expect, test } from "bun:test";
import { percentile, summarize } from "@/../scripts/benchmark-tui.ts";

describe("benchmark statistics", () => {
  test("interpolates percentiles from sorted samples", () => {
    expect(percentile([30, 10, 20], 0.5)).toBe(20);
    expect(percentile([0, 10], 0.95)).toBe(9.5);
  });

  test("reports robust summary statistics", () => {
    const summary = summarize([10, 11, 12, 100]);
    expect(summary).toMatchObject({
      median: 11.5,
      mad: 1,
      min: 10,
      max: 100,
    });
    expect(summary.p95).toBeCloseTo(86.8);
  });
});
