import { describe, expect, it } from "vitest";
import { modelTestMatch } from "../worker/cricket-test";
const match=(homeTeam:string,awayTeam:string,winner:string|null,result:string|null,startTime:string)=>({homeTeam,awayTeam,winner,result,startTime});
describe("Test cricket empirical result model",()=>{
 it("returns a normalized home/draw/away distribution from prior verified outcomes",()=>{
  const history=[];
  for(let i=1;i<=12;i++){
   const date=`2020-01-${String(i).padStart(2,"0")}T00:00:00Z`;
   history.push(match("Home","Other",i%3===0?"Other":"Home",null,date));
   history.push(match("Away","Other",i%2===0?"Away":null,i%2===0?null:"draw",date));
  }
  const out=modelTestMatch({homeTeam:"Home",awayTeam:"Away",kickoff:"2021-01-01T00:00:00Z",history,minimumMatches:10});
  expect(out.probabilities.map(x=>x.outcome)).toEqual(["HOME","DRAW","AWAY"]);
  expect(out.probabilities.reduce((s,x)=>s+x.probability,0)).toBeCloseTo(1,12);
  expect(out.market).toBe("CRICKET_TEST_MATCH_RESULT");
 });
 it("excludes matches at or after kickoff",()=>{
  const history=Array.from({length:12},(_,i)=>match(i%2?"Home":"Away","Other",i%2?"Home":"Away",null,"2025-01-01T00:00:00Z"));
  expect(()=>modelTestMatch({homeTeam:"Home",awayTeam:"Away",kickoff:"2025-01-01T00:00:00Z",history,minimumMatches:3})).toThrow(/Insufficient prior verified/);
 });
 it("rejects insufficient team history",()=>{
  const history=Array.from({length:4},(_,i)=>match("Home","Other","Home",null,`2020-01-0${i+1}T00:00:00Z`));
  expect(()=>modelTestMatch({homeTeam:"Home",awayTeam:"Away",kickoff:"2021-01-01T00:00:00Z",history,minimumMatches:3})).toThrow(/Insufficient prior verified/);
 });
});
