import {describe,expect,it} from "vitest";
import {calibrationBins,compareModelRows} from "../worker/learning";
import type {EvaluationRow} from "../worker/evaluation";
function row(version:string,fixture:string,p:number,score:number):EvaluationRow[]{return [["HOME",p],["DRAW",(1-p)*.25],["AWAY",(1-p)*.75]].map(([outcome,v])=>({sport:"FOOTBALL",market:"1X2",model_version:version,fixture_id:fixture,run_id:version,final_probability:Number(v),outcome:String(outcome),start_time:"2025-01-01T00:00:00Z",home_score:score,away_score:0}));}
describe("learning diagnostics",()=>{
 it("returns populated and empty reliability bins",()=>{const bins=calibrationBins(row("m","f",.8,1),10);expect(bins).toHaveLength(10);expect(bins.reduce((s,x)=>s+x.count,0)).toBe(3);expect(bins[8].count).toBe(1);});
 it("compares models on paired fixtures only",()=>{const rows=Array.from({length:120},(_,i)=>[...row("base","f"+i,.4,i%2),...row("candidate","f"+i,.7,i%2)]).flat();const result=compareModelRows(rows,"1X2","candidate","base",100);expect(result.pairedFixtures).toBe(120);expect(result.candidateWins).toBe(true);});
 it("refuses small samples",()=>{const rows=Array.from({length:10},(_,i)=>[...row("base","f"+i,.4,1),...row("candidate","f"+i,.7,1)]).flat();expect(()=>compareModelRows(rows,"1X2","candidate","base",100)).toThrow(/Insufficient paired/);});
});
