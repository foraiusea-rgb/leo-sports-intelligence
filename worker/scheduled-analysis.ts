import type { Env } from "./types";
import { footballProbabilities } from "./math";

type Match={fixture_id:string;start_time:string;home_team:string;away_team:string;home_score:number;away_score:number};
type Target={id:string;competition:string;home_team:string;away_team:string;start_time:string;data_quality:string};
const uid=()=>crypto.randomUUID();

function expectedGoals(target:Target,history:Match[],minTeam=3,minLeague=12){
 const prior=history.filter(m=>m.start_time<target.start_time);
 const home=prior.filter(m=>m.home_team===target.home_team||m.away_team===target.home_team);
 const away=prior.filter(m=>m.home_team===target.away_team||m.away_team===target.away_team);
 if(prior.length<minLeague||home.length<minTeam||away.length<minTeam)return null;
 const avg=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
 const leagueHome=avg(prior.map(x=>x.home_score)),leagueAway=avg(prior.map(x=>x.away_score));
 if(!(leagueHome>0&&leagueAway>0))return null;
 const gf=(team:string,xs:Match[])=>xs.map(x=>x.home_team===team?x.home_score:x.away_score);
 const ga=(team:string,xs:Match[])=>xs.map(x=>x.home_team===team?x.away_score:x.home_score);
 const homeAttack=avg(gf(target.home_team,home)),homeDefence=avg(ga(target.home_team,home));
 const awayAttack=avg(gf(target.away_team,away)),awayDefence=avg(ga(target.away_team,away));
 const lambdaHome=Math.max(.15,Math.min(5,leagueHome*(homeAttack/leagueHome)*(awayDefence/leagueHome)));
 const lambdaAway=Math.max(.15,Math.min(5,leagueAway*(awayAttack/leagueAway)*(homeDefence/leagueAway)));
 return {lambdaHome,lambdaAway,homeMatches:home.length,awayMatches:away.length,leagueMatches:prior.length};
}

export async function runScheduledAnalysis(env:Env,slot:string,now=new Date()){
 const existing=await env.DB.prepare("SELECT id FROM prediction_runs WHERE scheduled_slot=?").bind(slot).first();
 if(existing)return {skipped:true,reason:"This scheduled slot already has a run."};
 const runId=uid(),started=now.toISOString(),slotStart=new Date(slot.replace(/-(\d{2}):(\d{2})$/,"T$1:$2:00Z"));
 const runInsert=await env.DB.prepare("INSERT OR IGNORE INTO prediction_runs(id,run_type,scheduled_slot,started_at,status,model_version,notes) VALUES(?,?,?,?,?,?,?)")
  .bind(runId,"SCHEDULED",slot,started,"STARTED","football-rolling-goals-poisson-0.1.0","Automatic pre-match research snapshots; historical goals-only model. Cricket deliberately withheld.").run();
 if((runInsert.meta?.changes||0)===0)return {skipped:true,reason:"Scheduled slot was claimed by another invocation."};
 const horizon=new Date(now.getTime()+48*60*60*1000).toISOString();
 const targetsResult=await env.DB.prepare("SELECT id,competition,home_team,away_team,start_time,data_quality FROM fixtures WHERE sport='FOOTBALL' AND status<>'COMPLETED' AND start_time>? AND start_time<=? ORDER BY start_time ASC LIMIT 100").bind(now.toISOString(),horizon).all();
 let generated=0,skippedInsufficient=0,skippedExisting=0;
 for(const raw of targetsResult.results||[]){
  const target=raw as unknown as Target;
  const historyResult=await env.DB.prepare("SELECT f.id AS fixture_id,f.start_time,f.home_team,f.away_team,rs.home_score,rs.away_score FROM fixtures f JOIN results rs ON rs.fixture_id=f.id WHERE f.sport='FOOTBALL' AND f.competition=? AND f.status='COMPLETED' AND rs.verified=1 AND rs.home_score IS NOT NULL AND rs.away_score IS NOT NULL AND f.start_time<? ORDER BY f.start_time DESC LIMIT 500").bind(target.competition,target.start_time).all();
  const history=(historyResult.results||[]).map((x:any)=>({fixture_id:String(x.fixture_id),start_time:String(x.start_time),home_team:String(x.home_team),away_team:String(x.away_team),home_score:Number(x.home_score),away_score:Number(x.away_score)}));
  const rates=expectedGoals(target,history);
  if(!rates){skippedInsufficient++;continue;}
  const existingPred=await env.DB.prepare("SELECT id FROM predictions WHERE run_id=? AND fixture_id=? LIMIT 1").bind(runId,target.id).first();
  if(existingPred){skippedExisting++;continue;}
  const outputs=footballProbabilities(rates.lambdaHome,rates.lambdaAway);
  const statements=outputs.map(p=>env.DB.prepare("INSERT INTO predictions(id,run_id,fixture_id,sport,market,outcome,model_probability,market_probability,final_probability,fair_odds,available_odds,estimated_edge,accepted,rejection_reason,data_quality,model_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(uid(),runId,target.id,"FOOTBALL",p.market,p.outcome,p.probability,null,p.probability,p.probability>0?1/p.probability:null,null,null,0,"Experimental automated goals-only baseline; no point-in-time xG, lineups, injuries or market blend.",target.data_quality,"football-rolling-goals-poisson-0.1.0",started));
  await env.DB.batch(statements);generated+=outputs.length;
 }
 const finished=new Date().toISOString();
 await env.DB.prepare("UPDATE prediction_runs SET completed_at=?,status='COMPLETED',notes=? WHERE id=?")
  .bind(finished,JSON.stringify({targetFixtures:(targetsResult.results||[]).length,predictionsCreated:generated,skippedInsufficientHistory:skippedInsufficient,skippedExisting,windowHours:48,model:"football-rolling-goals-poisson-0.1.0",method:"Goals-only rolling team rates; no market blend; cricket withheld."}),runId).run();
 await env.DB.prepare("INSERT INTO audit_log(id,action,entity_type,entity_id,detail) VALUES(?,?,?,?,?)")
  .bind(uid(),"SCHEDULED_FORECASTS_CREATED","run",runId,JSON.stringify({slot,predictionsCreated:generated,skippedInsufficientHistory:skippedInsufficient})).run();
 return {run_id:runId,slot,targetFixtures:(targetsResult.results||[]).length,predictionsCreated:generated,skippedInsufficientHistory:skippedInsufficient,skippedExisting};
}
