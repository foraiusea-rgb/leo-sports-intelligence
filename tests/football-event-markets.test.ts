import { describe,expect,it } from "vitest";
import { estimateFootballEventMarkets } from "../worker/football-event-markets";
const rows=(n:number,c:number,y:number,r=0)=>Array.from({length:n},()=>({teamName:"",corners:c,yellowCards:y,redCards:r}));
describe("football corners and cards model",()=>{
 it("creates normalized over/under distributions for event count markets",()=>{
  const out=estimateFootballEventMarkets({homeTeam:"A",awayTeam:"B",homeHistory:rows(8,5,2),awayHistory:rows(8,4,1)});
  expect(out.markets).toHaveLength(6);
  for(const market of out.markets)expect(market.outcomes[0].probability+market.outcomes[1].probability).toBeCloseTo(1,12);
  expect(out.expected.corners).toBe(9);
  expect(out.expected.cards).toBe(3);
 });
 it("rejects insufficient history rather than inventing event rates",()=>{
  expect(()=>estimateFootballEventMarkets({homeTeam:"A",awayTeam:"B",homeHistory:rows(2,5,2),awayHistory:rows(8,4,1)})).toThrow(/Insufficient event history/);
 });
 it("rejects missing corners or card observations",()=>{
  const missing=rows(8,5,2);for(let i=0;i<4;i++)missing[i].corners=null;
  expect(()=>estimateFootballEventMarkets({homeTeam:"A",awayTeam:"B",homeHistory:missing,awayHistory:rows(8,4,1)})).toThrow(/Insufficient corners observations/);
 });
});
