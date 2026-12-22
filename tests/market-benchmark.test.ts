import {describe,it,expect} from "vitest";
import {benchmarkMarkets,type MarketPriceRow,type ModelForecastRow} from "../worker/market-benchmark";
const kickoff="2025-01-01T20:00:00.000Z";
function prices():MarketPriceRow[]{return [["HOME",2],["DRAW",4],["AWAY",4]].map(([outcome,odds])=>({fixture_id:"f1",market:"1X2",outcome,decimal_odds:Number(odds),source:"MANUAL",captured_at:"2025-01-01T19:50:00.000Z",start_time:kickoff,home_score:2,away_score:0}));}
function forecasts():ModelForecastRow[]{return [["HOME",.7],["DRAW",.2],["AWAY",.1]].map(([outcome,p])=>({fixture_id:"f1",market:"1X2",outcome,probability:Number(p),model_version:"m1",run_id:"r1",created_at:"2025-01-01T19:45:00.000Z",start_time:kickoff,home_score:2,away_score:0}));}
describe("historical market benchmark",()=>{
 it("normalizes odds and compares on paired fixtures",()=>{const r=benchmarkMarkets(prices(),forecasts());expect(r.marketSummary[0].fixturesScored).toBe(1);expect(r.pairedSummary[0].fixturesCompared).toBe(1);expect(r.pairedSummary[0].brierImprovementForModel).toBeGreaterThan(0);});
 it("rejects incomplete market outcome sets",()=>{const r=benchmarkMarkets(prices().slice(0,2),forecasts());expect(r.marketSummary[0].excluded.incomplete).toBe(1);expect(r.pairedSummary).toHaveLength(0);});
 it("rejects odds captured at or after kickoff",()=>{const p=prices().map(x=>({...x,captured_at:kickoff}));const r=benchmarkMarkets(p,forecasts());expect(r.marketSummary[0].excluded.invalid).toBe(1);});
 it("rejects snapshots with excessive timestamp skew",()=>{const p=prices();p[2]={...p[2],captured_at:"2025-01-01T19:00:00.000Z"};const r=benchmarkMarkets(p,forecasts());expect(r.marketSummary[0].excluded.snapshotSkew).toBe(1);});
 it("rejects post-kickoff forecasts",()=>{const f=forecasts().map(x=>({...x,created_at:kickoff}));const r=benchmarkMarkets(prices(),f);expect(r.pairedSummary).toHaveLength(0);});
 it("does not score unverified or unsupported result rows",()=>{const p=prices().map(x=>({...x,market:"CORNERS"}));const r=benchmarkMarkets(p,forecasts());expect(r.marketSummary).toHaveLength(0);});
});
