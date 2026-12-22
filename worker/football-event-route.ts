import type { Env } from "./types";
import { estimateFootballEventMarkets } from "./football-event-markets";
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const uid=()=>crypto.randomUUID();
export async function handleFootballEventAnalysis(request:Request,env:Env):Promise<Response|null>{
 if(new URL(request.url).pathname!=="/api/football/event-markets"||request.method!=="POST")return null;
 const body:any=await request.json().catch(()=>({}));
 if(typeof body.fixture_id!=="string")return json({error:"fixture_id is required."},400);
 const fixture:any=await env.DB.prepare("SELECT * FROM fixtures WHERE id=? AND sport='FOOTBALL'").bind(body.fixture_id).first();
 if(!fixture)return json({error:"Football fixture not found."},404);
 const [home,away]=await Promise.all([
  env.DB.prepare("SELECT s.corners_for,s.yellow_cards,s.red_cards FROM team_match_stats s JOIN fixtures f ON f.id=s.fixture_id JOIN results r ON r.fixture_id=f.id WHERE f.sport='FOOTBALL' AND f.competition=? AND f.status='COMPLETED' AND r.verified=1 AND f.start_time<? AND s.team_name=? AND s.metric_set='EVENT_STATS_V2' ORDER BY f.start_time DESC LIMIT 100").bind(fixture.competition,fixture.start_time,fixture.home_team).all(),
  env.DB.prepare("SELECT s.corners_for,s.yellow_cards,s.red_cards FROM team_match_stats s JOIN fixtures f ON f.id=s.fixture_id JOIN results r ON r.fixture_id=f.id WHERE f.sport='FOOTBALL' AND f.competition=? AND f.status='COMPLETED' AND r.verified=1 AND f.start_time<? AND s.team_name=? AND s.metric_set='EVENT_STATS_V2' ORDER BY f.start_time DESC LIMIT 100").bind(fixture.competition,fixture.start_time,fixture.away_team).all()
 ]);
 const convert=(rows:any[])=>rows.map(x=>({teamName:"",corners:x.corners_for===null?null:Number(x.corners_for),yellowCards:x.yellow_cards===null?null:Number(x.yellow_cards),redCards:x.red_cards===null?null:Number(x.red_cards)}));
 let output;
 try{output=estimateFootballEventMarkets({homeTeam:String(fixture.home_team),awayTeam:String(fixture.away_team),homeHistory:convert((home.results||[]) as any[]),awayHistory:convert((away.results||[]) as any[]),minimumMatches:Number(body.minimum_matches)||5});}
 catch(e){return json({error:(e as Error).message,history:{home:(home.results||[]).length,away:(away.results||[]).length}},422);}
 const runId=uid(),now=new Date().toISOString();
 await env.DB.prepare("INSERT INTO prediction_runs(id,run_type,started_at,completed_at,status,model_version,notes) VALUES(?,?,?,?,?,?,?)").bind(runId,"FOOTBALL_EVENT_MARKETS",now,now,"COMPLETED",output.modelVersion,JSON.stringify({fixture_id:fixture.id,history_cutoff:fixture.start_time})).run();
 const predictionIds:string[]=[];
 for(const market of output.markets)for(const outcome of market.outcomes){const pid=uid();await env.DB.prepare("INSERT INTO predictions(id,run_id,fixture_id,sport,market,outcome,model_probability,market_probability,final_probability,fair_odds,available_odds,estimated_edge,accepted,rejection_reason,data_quality,model_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(pid,runId,fixture.id,"FOOTBALL",market.market,outcome.outcome,outcome.probability,null,outcome.probability,1/outcome.probability,null,null,0,"Experimental event-count baseline; no venue/opponent/referee/lineup adjustment; not calibrated or approved.","PARTIAL",output.modelVersion,now).run();predictionIds.push(pid);}
 await env.DB.prepare("INSERT INTO audit_log(id,action,entity_type,entity_id,detail) VALUES(?,?,?,?,?)").bind(uid(),"FOOTBALL_EVENT_MARKETS_CREATED","run",runId,JSON.stringify({fixture_id:fixture.id,history:output.history})).run();
 return json({run_id:runId,prediction_ids:predictionIds,...output,warning:"Experimental corners/cards baseline only; probabilities are not calibrated or approved."});
}
