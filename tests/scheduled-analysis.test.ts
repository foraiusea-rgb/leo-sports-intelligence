import {describe,it,expect} from "vitest";
import {estimateScheduledFootballRates} from "../worker/scheduled-analysis";
const target={id:"future",competition:"League",home_team:"A",away_team:"B",start_time:"2025-02-01T15:00:00.000Z",data_quality:"PARTIAL"};
const history=Array.from({length:16},(_,i)=>({fixture_id:String(i),start_time:new Date(Date.parse("2025-01-01T00:00:00Z")+i*86400000).toISOString(),home_team:i%2?"B":"A",away_team:i%2?"A":"B",home_score:i%3===0?2:1,away_score:i%3===0?0:1}));
describe("scheduled football rate estimator",()=>{
 it("returns deterministic finite rates with sufficient earlier history",()=>{const r=estimateScheduledFootballRates(target,history);expect(r).not.toBeNull();expect(Number.isFinite(r!.lambdaHome)).toBe(true);expect(Number.isFinite(r!.lambdaAway)).toBe(true);});
 it("withholds forecasts when team or league history is insufficient",()=>{expect(estimateScheduledFootballRates(target,history.slice(0,5))).toBeNull();});
 it("does not use matches at or after kickoff",()=>{const future=[...history,{...history[0],fixture_id:"after",start_time:target.start_time}];expect(estimateScheduledFootballRates(target,future)).toEqual(estimateScheduledFootballRates(target,history));});
 it("isolates fixtures with no matching team history",()=>{expect(estimateScheduledFootballRates({...target,home_team:"Unknown"},history)).toBeNull();});
});
