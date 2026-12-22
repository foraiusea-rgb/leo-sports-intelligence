import type { Env } from "./types";
import { modelTestMatch, type TestMatchRecord } from "./cricket-test";
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const uid=()=>crypto.randomUUID();
export async function handleTestCricketAnalysis(request:Request,env:Env):Promise<Response|null>{
 if(new URL(request.url).pathname!=="/api/cricket/test-analyse"||request.method!=="POST")return null;
 const body:any=await request.json().catch(()=>({}));
 if(typeof body.fixture_id!=="string")return json({error:"fixture_id is required."},400);
 const fixture:any=await env.DB.prepare("SELECT * FROM fixtures WHERE id=? AND sport='CRICKET'").bind(body.fixture_id).first();
 if(!fixture)return json({error:"Cricket fixture not found."},404);
 if(!["TEST","TESTS","TEST_MATCH"].includes(String(fixture.format||"").toUpperCase()))return json({error:"This endpoint is reserved for Test cricket fixtures."},422);
 const rows=await env.DB.prepare("SELECT f.home_team,f.away_team,f.start_time,r.result_json,r.verified FROM fixtures f JOIN results r ON r.fixture_id=f.id WHERE f.sport='CRICKET' AND upper(f.format) IN ('TEST','TESTS','TEST_MATCH') AND r.verified=1 AND f.start_time<? AND (f.home_team IN (?,?) OR f.away_team IN (?,?)) ORDER BY f.start_time DESC LIMIT 2000")
  .bind(fixture.start_time,fixture.home_team,fixture.away_team,fixture.home_team,fixture.away_team).all();
 const history:TestMatchRecord[]=(rows.results||[]).map((row:any)=>{
  let result:any={};try{result=JSON.parse(String(row.result_json||"{}"));}catch{}
  return {homeTeam:String(row.home_team),awayTeam:String(row.away_team),winner:typeof result.winner==="string"?result.winner:null,result:typeof result.result==="string"?result.result:null,startTime:String(row.start_time)};
 });
 let output;
 try{output=modelTestMatch({homeTeam:String(fixture.home_team),awayTeam:String(fixture.away_team),kickoff:String(fixture.start_time),history,minimumMatches:Number(body.minimum_matches)||10});}
 catch(e){return json({error:(e as Error).message,history_rows:history.length},422);}
 const runId=uid(),now=new Date().toISOString();
 await env.DB.prepare("INSERT INTO prediction_runs(id,run_type,started_at,completed_at,status,model_version,notes) VALUES(?,?,?,?,?,?,?)").bind(runId,"CRICKET_TEST_EMPIRICAL",now,now,"COMPLETED",output.modelVersion,JSON.stringify({fixture_id:fixture.id,history_cutoff:fixture.start_time})).run();
 const predictionIds:string[]=[];
 for(const item of output.probabilities){const predictionId=uid();await env.DB.prepare("INSERT INTO predictions(id,run_id,fixture_id,sport,market,outcome,model_probability,market_probability,final_probability,fair_odds,available_odds,estimated_edge,accepted,rejection_reason,data_quality,model_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(predictionId,runId,fixture.id,"CRICKET",output.market,item.outcome,item.probability,null,item.probability,1/item.probability,null,null,0,"Experimental Test result baseline; no venue/player/toss/weather/duration adjustment; not calibrated or approved.","PARTIAL",output.modelVersion,now).run();predictionIds.push(predictionId);}
 await env.DB.prepare("INSERT INTO audit_log(id,action,entity_type,entity_id,detail) VALUES(?,?,?,?,?)").bind(uid(),"CRICKET_TEST_SNAPSHOT_CREATED","run",runId,JSON.stringify({fixture_id:fixture.id,history:output.history})).run();
 return json({run_id:runId,prediction_ids:predictionIds,...output,warning:"Experimental Test cricket research baseline only; probabilities are not calibrated or approved."});
}
