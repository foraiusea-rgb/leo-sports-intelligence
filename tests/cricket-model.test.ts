import { describe, expect, it } from "vitest";
import { simulateCricketMatch } from "../worker/cricket-model";

const scores = Array.from({ length: 30 }, (_, i) => 140 + i);

describe("simulateCricketMatch", () => {
  it("is deterministic for the same seed", () => {
    const a = simulateCricketMatch({ homeScores: scores, awayScores: scores, simulations: 5000, seed: 7 });
    const b = simulateCricketMatch({ homeScores: scores, awayScores: scores, simulations: 5000, seed: 7 });
    expect(a.probabilities).toEqual(b.probabilities);
  });

  it("returns probabilities summing to one", () => {
    const result = simulateCricketMatch({
      homeScores: scores.map(x => x + 30),
      awayScores: scores,
      simulations: 5000,
      seed: 42,
    });
    const total = result.probabilities.reduce((sum, item) => sum + item.probability, 0);
    expect(total).toBeCloseTo(1, 12);
    expect(result.probabilities[0].probability).toBeGreaterThan(result.probabilities[2].probability);
  });

  it("rejects insufficient historical innings", () => {
    expect(() => simulateCricketMatch({ homeScores: [100], awayScores: scores })).toThrow(/at least 20/);
  });

  it("rejects invalid simulation counts", () => {
    expect(() => simulateCricketMatch({ homeScores: scores, awayScores: scores, simulations: 10 })).toThrow(/between 1,000 and 100,000/);
  });

  it("rejects invalid score observations", () => {
    expect(() => simulateCricketMatch({ homeScores: [...scores.slice(1), -1], awayScores: scores })).toThrow(/invalid totals/);
  });
});
