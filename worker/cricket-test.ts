export type TestOutcome = "HOME" | "DRAW" | "AWAY";
export interface TestMatchRecord {
  homeTeam: string;
  awayTeam: string;
  winner: string | null;
  result: string | null;
  startTime: string;
}
export interface TestModelInput {
  homeTeam: string;
  awayTeam: string;
  kickoff: string;
  history: TestMatchRecord[];
  minimumMatches?: number;
}
export interface TestModelOutput {
  modelVersion: string;
  market: "CRICKET_TEST_MATCH_RESULT";
  probabilities: { outcome: TestOutcome; probability: number }[];
  history: { homeMatches: number; awayMatches: number };
  method: string;
}
function outcomeFor(team: string, match: TestMatchRecord): TestOutcome | null {
  const result = String(match.result || "").toLowerCase();
  if (result === "draw" || result === "drawn" || result === "tie") return "DRAW";
  if (match.winner) {
    if (match.winner === team) return "HOME";
    return "AWAY";
  }
  return null;
}
function smoothedRates(team: string, history: TestMatchRecord[]) {
  let wins = 0, draws = 0, losses = 0;
  for (const match of history) {
    const outcome = outcomeFor(team, match);
    if (outcome === "DRAW") draws++;
    else if (outcome === "HOME") wins++;
    else if (outcome === "AWAY") losses++;
  }
  const total = wins + draws + losses;
  return { wins: (wins + 0.5) / (total + 1.5), draws: (draws + 0.5) / (total + 1.5), losses: (losses + 0.5) / (total + 1.5), total };
}
export function modelTestMatch(input: TestModelInput): TestModelOutput {
  if (!input.homeTeam || !input.awayTeam || input.homeTeam === input.awayTeam) throw new Error("Two distinct Test match teams are required.");
  const cutoff = Date.parse(input.kickoff);
  if (!Number.isFinite(cutoff)) throw new Error("A valid kickoff timestamp is required.");
  const prior = input.history.filter(m => {
    const t = Date.parse(m.startTime);
    return Number.isFinite(t) && t < cutoff &&
      (m.homeTeam === input.homeTeam || m.awayTeam === input.homeTeam || m.homeTeam === input.awayTeam || m.awayTeam === input.awayTeam);
  });
  const homeHistory = prior.filter(m => m.homeTeam === input.homeTeam || m.awayTeam === input.homeTeam);
  const awayHistory = prior.filter(m => m.homeTeam === input.awayTeam || m.awayTeam === input.awayTeam);
  const minimum = input.minimumMatches ?? 10;
  if (!Number.isInteger(minimum) || minimum < 3 || minimum > 100) throw new Error("minimumMatches must be an integer from 3 to 100.");
  if (homeHistory.length < minimum || awayHistory.length < minimum) throw new Error(`Insufficient prior verified Test results: home team ${homeHistory.length}/${minimum}, away team ${awayHistory.length}/${minimum}.`);
  const h = smoothedRates(input.homeTeam, homeHistory), a = smoothedRates(input.awayTeam, awayHistory);
  const raw = [Math.sqrt(h.wins * a.losses), Math.sqrt(h.draws * a.draws), Math.sqrt(h.losses * a.wins)];
  const sum = raw.reduce((x, y) => x + y, 0);
  if (!(sum > 0) || !Number.isFinite(sum)) throw new Error("Could not derive a stable Test result distribution.");
  const probabilities = raw.map((p, i) => ({ outcome: (["HOME", "DRAW", "AWAY"] as const)[i], probability: p / sum }));
  return {
    modelVersion: "leo-cricket-test-empirical-v1",
    market: "CRICKET_TEST_MATCH_RESULT",
    probabilities,
    history: { homeMatches: h.total, awayMatches: a.total },
    method: "Jeffreys-smoothed team win/draw/loss rates, paired as home-team win vs away-team loss, draw vs draw, and home-team loss vs away-team win. No venue, toss, player, pitch, weather, match-duration or opposition-strength adjustment; research baseline only."
  };
}
