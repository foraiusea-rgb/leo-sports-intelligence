export type CricketOutcome = "HOME" | "TIE" | "AWAY";

export interface CricketModelInput {
  homeScores: number[];
  awayScores: number[];
  simulations?: number;
  seed?: number;
}

export interface CricketModelOutput {
  market: "CRICKET_MATCH_WIN";
  probabilities: { outcome: CricketOutcome; probability: number }[];
  simulations: number;
  homeSampleSize: number;
  awaySampleSize: number;
  modelVersion: string;
  method: string;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14) >>> 0) >>> 0) / 4294967296;
  };
}

function validateScores(scores: number[], name: string) {
  if (scores.length < 20) throw new Error(`${name} needs at least 20 historical innings in the same competition and format.`);
  if (scores.some(x => !Number.isFinite(x) || x < 0 || x > 1000)) throw new Error(`${name} historical innings contain invalid totals.`);
}

export function simulateCricketMatch(input: CricketModelInput): CricketModelOutput {
  validateScores(input.homeScores, "Home team");
  validateScores(input.awayScores, "Away team");
  const simulations = input.simulations ?? 20000;
  if (!Number.isInteger(simulations) || simulations < 1000 || simulations > 100000) {
    throw new Error("Simulation count must be an integer between 1,000 and 100,000.");
  }
  const random = seededRandom(input.seed ?? 20261222);
  let home = 0, tie = 0, away = 0;
  for (let i = 0; i < simulations; i++) {
    const homeScore = input.homeScores[Math.floor(random() * input.homeScores.length)];
    const awayScore = input.awayScores[Math.floor(random() * input.awayScores.length)];
    if (homeScore > awayScore) home++;
    else if (homeScore < awayScore) away++;
    else tie++;
  }
  return {
    market: "CRICKET_MATCH_WIN",
    probabilities: [
      { outcome: "HOME", probability: home / simulations },
      { outcome: "TIE", probability: tie / simulations },
      { outcome: "AWAY", probability: away / simulations },
    ],
    simulations,
    homeSampleSize: input.homeScores.length,
    awaySampleSize: input.awayScores.length,
    modelVersion: "cricket-empirical-score-bootstrap-0.1.0",
    method: "Paired empirical innings-score bootstrap, scoped to the same competition and format. No player, toss, venue, or opponent adjustment; historical score distributions are used as a transparent baseline, not a validated production forecast.",
  };
}
