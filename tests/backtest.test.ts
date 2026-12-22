import {describe,it,expect} from "vitest";
import {runChronologicalBacktest,type HistoricalMatch} from "../worker/backtest";
function data():HistoricalMatch[]{const a:HistoricalMatch[]=[];for(let i=0;i<18;i++){const home="Team "+(i%4),away="Team "+((i+1)%4);a.push({fixture_id:"m"+i,competition:"League",start_time:new Date(Date.UTC(2020,0,i+1)).toISOString(),home_team:home,away_team:away,home_score:1+i%3,away_score:i%2});}return a;}
describe("chronological football backtest",()=>{
 it("does not score early fixtures before history threshold",()=>{const r=runChronologicalBacktest(data(),{minLeagueMatches:8,minTeamMatches:2});expect(r.skipped.insufficientHistory).toBeGreaterThan(0);expect(r.fixturesScored).toBeGreaterThan(0);});
 it("is deterministic and emits complete markets",()=>{const x=data(),a=runChronologicalBacktest(x,{minLeagueMatches:8,minTeamMatches:2}),b=runChronologicalBacktest(x,{minLeagueMatches:8,minTeamMatches:2});expect(a.predictions).toEqual(b.predictions);for(const m of a.markets)expect(m.fixturesScored).toBe(a.fixturesScored);});
 it("does not use later matches to predict earlier matches",()=>{const x=data(),base=runChronologicalBacktest(x,{minLeagueMatches:8,minTeamMatches:2});x.push({fixture_id:"future",competition:"League",start_time:"2030-01-01T00:00:00Z",home_team:"Team 0",away_team:"Team 1",home_score:99,away_score:0});const extended=runChronologicalBacktest(x,{minLeagueMatches:8,minTeamMatches:2});expect(extended.predictions.filter(p=>p.fixture_id!=="future")).toEqual(base.predictions);});
 it("isolates competitions",()=>{const x=data().map(m=>({...m,competition:"Other"}));const r=runChronologicalBacktest(x,{minLeagueMatches:8,minTeamMatches:2});expect(r.fixturesScored).toBe(0);});
 it("rejects invalid history thresholds",()=>expect(()=>runChronologicalBacktest(data(),{minTeamMatches:0})).toThrow());
});
