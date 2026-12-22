import {describe,expect,it} from "vitest";
import {calibrationBins,compareModelRows} from "../worker/learning";
import type {EvaluationRow} from "../worker/evaluation";
function rows(version:string,fixture:string,probabilities:number[],home:number,away:number):EvaluationRow[]{
 const outcomes=["HOME","TIE","AWAY"];
 return outcomes.map((outcome,i)=>({sport:"CRICKET",market:"CRICKET_MATCH_WIN",model_version:version,fixture_id:fixture,run_id:"run-"+version,final_probability:probabilities[i],outcome,start_time:"2025-01-01T00:00:00Z",home_score:home,away_score:away}));
}
describe("cricket learning diagnostics",()=>{
 it("includes verified cricket outcome categories in reliability bins",()=>{
  const data=rows("v1","f1",[.7,.1,.2],180,150);
  const bins=calibrationBins(data,10);
  expect(bins.reduce((n,x)=>n+x.count,0)).toBe(3);
  expect(bins[7].count).toBe(1);
  expect(bins[7].observedFrequency).toBe(1);
 });
 it("scores tied cricket results as TIE",()=>{
  const data=rows("v1","f1",[.2,.6,.2],150,150);
  const bins=calibrationBins(data,10);
  expect(bins[6].observedFrequency).toBe(1);
 });
 it("compares candidate and baseline on paired fixtures even when run IDs differ",()=>{
  const data=Array.from({length:120},(_,i)=>[
   ...rows("base","f"+i,[.4,.2,.4],180,140),
   ...rows("candidate","f"+i,[.8,.1,.1],180,140)
  ]).flat();
  const result=compareModelRows(data,"CRICKET_MATCH_WIN","candidate","base",100);
  expect(result.pairedFixtures).toBe(120);
  expect(result.candidateWins).toBe(true);
 });
 it("rejects incomplete or unnormalized outcome distributions",()=>{
  const data=rows("v1","f1",[.7,.1,.2],180,150).slice(0,2);
  expect(calibrationBins(data,10).reduce((n,x)=>n+x.count,0)).toBe(0);
 });
 it("refuses insufficient paired samples",()=>{
  const data=Array.from({length:10},(_,i)=>[
   ...rows("base","f"+i,[.4,.2,.4],180,140),
   ...rows("candidate","f"+i,[.8,.1,.1],180,140)
  ]).flat();
  expect(()=>compareModelRows(data,"CRICKET_MATCH_WIN","candidate","base",100)).toThrow(/Insufficient paired/);
 });
 it("uses explicit Cricsheet winner metadata for super-over outcomes",()=>{
  const base=rows("base","super",[.4,.2,.4],150,150).map(x=>({...x,actual_outcome:"AWAY"}));
  const candidate=rows("candidate","super",[.2,.1,.7],150,150).map(x=>({...x,actual_outcome:"AWAY"}));
  const result=compareModelRows([...base,...candidate] as any,"CRICKET_MATCH_WIN","candidate","base",1);
  expect(result.pairedFixtures).toBe(1);
  expect(result.candidateWins).toBe(true);
 });
 it("excludes duplicate outcome labels from model comparison",()=>{
  const base=rows("base","f1",[.4,.2,.4],180,150);
  const candidate=rows("candidate","f1",[.8,.1,.1],180,150);
  candidate.push({...candidate[0],final_probability:.2});
  expect(()=>compareModelRows([...base,...candidate],"CRICKET_MATCH_WIN","candidate","base",1)).toThrow(/Insufficient paired/);
 });
 it("excludes incomplete candidate distributions from paired scoring",()=>{
  const base=rows("base","f1",[.4,.2,.4],180,150);
  const candidate=rows("candidate","f1",[.8,.1,.1],180,150).slice(0,2);
  expect(()=>compareModelRows([...base,...candidate],"CRICKET_MATCH_WIN","candidate","base",1)).toThrow(/Insufficient paired/);
 });
 });
