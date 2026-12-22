import {describe,it,expect} from "vitest";
import {deriveAdvancedMarkets,deriveHandicapMarkets,dixonColesScoreMatrix,estimateExpectedGoals} from "../worker/football-advanced";
const sample=(venue:"HOME"|"AWAY",xgFor:number,xgAgainst:number):any=>({venue,xgFor,xgAgainst,goalsFor:2,goalsAgainst:1});
describe("advanced football model",()=>{
 it("uses venue-aware xG and opponent defensive rates",()=>{
  const result=estimateExpectedGoals({home:[sample("HOME",1.8,.8),sample("HOME",1.6,.9),sample("HOME",1.7,.7)],away:[sample("AWAY",1.2,1.4),sample("AWAY",1.1,1.5),sample("AWAY",1.3,1.3)],leagueHomeGoals:1.5,leagueAwayGoals:1.2,leagueHomeXg:1.5,leagueAwayXg:1.2});
  expect(result.lambdaHome).toBeGreaterThan(0);expect(result.lambdaAway).toBeGreaterThan(0);
 });
 it("normalizes Dixon-Coles score matrix and derives mutually exclusive markets",()=>{
  const matrix=dixonColesScoreMatrix(1.45,1.1);expect(Math.abs(matrix.flat().reduce((a,b)=>a+b,0)-1)).toBeLessThan(1e-10);
  const out=deriveAdvancedMarkets(matrix);expect(out.markets[0].outcomes.reduce((s,x)=>s+x.probability,0)).toBeCloseTo(1,10);
  expect(out.topCorrectScores.length).toBe(5);
 });
 it("derives Asian and European handicap distributions from the score grid",()=>{
  const matrix=dixonColesScoreMatrix(1.45,1.1),markets=deriveHandicapMarkets(matrix);
  expect(markets).toHaveLength(7);
  for(const market of markets)expect(market.outcomes.reduce((sum,x)=>sum+x.probability,0)).toBeCloseTo(1,10);
  const asian=markets.find(x=>x.market==="ASIAN_HANDICAP"&&x.line===-0.5)!;
  const european=markets.find(x=>x.market==="EUROPEAN_HANDICAP"&&x.line===0)!;
  expect(asian.outcomes.find(x=>x.outcome==="PUSH")?.probability).toBe(0);
  expect(european.outcomes.find(x=>x.outcome==="DRAW")?.probability).toBeCloseTo(deriveAdvancedMarkets(matrix).markets[0].outcomes.find(x=>x.outcome==="DRAW")!.probability,10);
 });

 it("rejects inadequate team history",()=>expect(()=>estimateExpectedGoals({home:[],away:[],leagueHomeGoals:1.5,leagueAwayGoals:1.2,leagueHomeXg:0,leagueAwayXg:0})).toThrow());
});
