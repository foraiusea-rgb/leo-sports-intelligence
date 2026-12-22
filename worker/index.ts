import type { Env } from "./types";
import { footballProbabilities } from "./math";
import { estimateExpectedGoals, dixonColesScoreMatrix, deriveAdvancedMarkets, deriveHandicapMarkets } from "./football-advanced";
import { listMarketCatalogue, listMarketBook } from "./betfair";
import { captureBetfairFixture } from "./betfair-history";
import { explainWithOpenRouter } from "./openrouter";
import { runScheduledIngestion } from "./ingestion-scheduler";
import { handleIngestion } from "./ingestion";
import { handleCricketIngestion } from "./cricket-ingestion";
import { simulateCricketMatch } from "./cricket-model";
import { simulateAdvancedCricket } from "./cricket-advanced";
import { simulateCricketBallByBall } from "./cricket-ball-simulation";
import { handleTestCricketAnalysis } from "./cricket-test-route";
import { handleFootballEventAnalysis } from "./football-event-route";
import { runCricketChronologicalBacktest } from "./cricket-backtest";
import { evaluateRows } from "./evaluation";
import { calibrationBins, compareModelRows, isPromotionEligible } from "./learning";
import { runChronologicalBacktest } from "./backtest";
import { benchmarkMarkets } from "./market-benchmark";
import { runScheduledAnalysis } from "./scheduled-analysis";

const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const id=()=>crypto.randomUUID();
async function audit(env:Env,action:string,type?:string,entity?:string,detail?:string){await env.DB.prepare("INSERT INTO audit_log(id,action,entity_type,entity_id,detail) VALUES(?,?,?,?,?)").bind(id(),action,type||null,entity||null,detail||null).run();}
async function api(request:Request,env:Env):Promise<Response>{
 const url=new URL(request.url),path=url.pathname;
 const ingestionResponse=await handleIngestion(request,env);if(ingestionResponse)return ingestionResponse;
 const cricketResponse=await handleCricketIngestion(request,env);if(cricketResponse)return cricketResponse;
 const testCricketResponse=await handleTestCricketAnalysis(request,env);if(testCricketResponse)return testCricketResponse;
 const footballEventResponse=await handleFootballEventAnalysis(request,env);if(footballEventResponse)return footballEventResponse;
 if(path==="/api/health")return json({ok:true,app:"Leo Sports Intelligence",mode:"research-and-paper-only",ordersEnabled:false,timezone:"Europe/Dublin"});
 if(path==="/api/data/coverage"&&request.method==="GET"){
  const [fixtures,football,cricket]=await Promise.all([
   env.DB.prepare("SELECT COUNT(*) AS total,SUM(CASE WHEN sport='FOOTBALL' THEN 1 ELSE 0 END) AS football,SUM(CASE WHEN sport='CRICKET' THEN 1 ELSE 0 END) AS cricket FROM fixtures").first() as Promise<any>,
   env.DB.prepare("SELECT COUNT(*) AS matches,COUNT(DISTINCT competition) AS competitions,COUNT(DISTINCT season) AS seasons FROM fixtures WHERE sport='FOOTBALL'").first() as Promise<any>,
   (async()=>{try{return await env.DB.prepare("SELECT (SELECT COUNT(*) FROM cricket_innings) AS innings,(SELECT COUNT(*) FROM cricket_deliveries) AS deliveries,(SELECT COUNT(DISTINCT fixture_id) FROM cricket_innings) AS matches FROM (SELECT 1)").first() as any;}catch(e){return {available:false,error:(e as Error).message};}})()
  ]);
  const teamStats=await (async()=>{try{return await env.DB.prepare("SELECT COUNT(*) AS rows,COUNT(DISTINCT fixture_id) AS matches,COUNT(DISTINCT team_name) AS teams FROM team_match_stats").first() as any;}catch(e){return {available:false,error:(e as Error).message};}})();
  const cricketTeams=cricket?.available===false?[]:(await env.DB.prepare("SELECT f.format,ci.batting_team AS team,COUNT(cd.id) AS deliveries,COUNT(DISTINCT ci.fixture_id) AS matches FROM cricket_deliveries cd JOIN cricket_innings ci ON ci.id=cd.innings_id JOIN fixtures f ON f.id=ci.fixture_id GROUP BY f.format,ci.batting_team ORDER BY f.format,ci.batting_team LIMIT 500").all()).results||[];\n  return json({fixtures:{total:Number(fixtures?.total)||0,football:Number(fixtures?.football)||0,cricket:Number(fixtures?.cricket)||0},football:{matches:Number(football?.matches)||0,competitions:Number(football?.competitions)||0,seasons:Number(football?.seasons)||0},cricket:{available:cricket?.available!==false,innings:Number(cricket?.innings)||0,deliveries:Number(cricket?.deliveries)||0,matches:Number(cricket?.matches)||0,team_delivery_counts:cricketTeams},football_event_stats:{available:teamStats?.available!==false,rows:Number(teamStats?.rows)||0,matches:Number(teamStats?.matches)||0,teams:Number(teamStats?.teams)||0,error:teamStats?.error||null},note:"Counts describe data currently stored in D1; they do not imply complete source coverage."});
 }

 if(path==="/api/fixtures"&&request.method==="GET"){const r=await env.DB.prepare("SELECT * FROM fixtures ORDER BY start_time ASC LIMIT 500").all();return json({fixtures:r.results});}
 if(path==="/api/fixtures"&&request.method==="POST"){
  const b:any=await request.json();if(!["FOOTBALL","CRICKET"].includes(b.sport)||!b.home_team||!b.away_team||!b.start_time) return json({error:"Missing or invalid fixture fields."},400);
  const fixtureId=id();await env.DB.prepare("INSERT INTO fixtures(id,sport,competition,season,home_team,away_team,start_time,format,data_quality) VALUES(?,?,?,?,?,?,?,?,?)").bind(fixtureId,b.sport,b.competition||"Unspecified",b.season||null,b.home_team,b.away_team,b.start_time,b.format||null,"MANUAL").run();await audit(env,"FIXTURE_CREATED","fixture",fixtureId);return json({id:fixtureId});
 }
 if(path==="/api/odds"&&request.method==="POST"){
  const b:any=await request.json();if(!b.fixture_id||!b.market||!b.outcome||!Number.isFinite(b.decimal_odds)||b.decimal_odds<=1)return json({error:"Valid fixture, market, outcome and decimal odds (>1) are required."},400);
  const fixture=await env.DB.prepare("SELECT id FROM fixtures WHERE id=?").bind(b.fixture_id).first();if(!fixture)return json({error:"Fixture not found."},404);
  await env.DB.prepare("INSERT INTO market_prices(id,fixture_id,market,outcome,decimal_odds,source,captured_at) VALUES(?,?,?,?,?,?,?)").bind(id(),b.fixture_id,b.market,b.outcome,b.decimal_odds,"MANUAL",new Date().toISOString()).run();return json({ok:true});
 }
 if(path==="/api/results"&&request.method==="POST"){
  const b:any=await request.json();if(!b.fixture_id||!Number.isFinite(b.home_score)||!Number.isFinite(b.away_score))return json({error:"Fixture and numeric scores required."},400);
  await env.DB.prepare("INSERT OR REPLACE INTO results(fixture_id,home_score,away_score,result_json,verified,source,recorded_at) VALUES(?,?,?,?,?,?,?)").bind(b.fixture_id,b.home_score,b.away_score,JSON.stringify(b),b.verified?1:0,b.source||"MANUAL",new Date().toISOString()).run();await env.DB.prepare("UPDATE fixtures SET status='COMPLETED' WHERE id=?").bind(b.fixture_id).run();return json({ok:true});
 }
 if(path==="/api/backtest/cricket"&&request.method==="POST"){
  const body:any=await request.json().catch(()=>({}));
  const competition=typeof body.competition==="string"&&body.competition.trim()?body.competition.trim():null;
  const format=typeof body.format==="string"?body.format.toUpperCase():null;
  if(format&&!["T20","ODI"].includes(format))return json({error:"format must be T20 or ODI."},400);
  const simulations=Number(body.simulations)||2000,minimumPriorInnings=Number(body.minimum_prior_innings)||20;
  if(!Number.isInteger(simulations)||simulations<1000||simulations>10000||!Number.isInteger(minimumPriorInnings)||minimumPriorInnings<20||minimumPriorInnings>300)return json({error:"simulations must be 1,000–10,000 and minimum_prior_innings 20–300."},400);
  const fixtureQuery=await env.DB.prepare("SELECT f.id,f.competition,f.format,f.start_time,f.home_team,f.away_team,rs.home_score,rs.away_score,rs.result_json,rs.verified FROM fixtures f JOIN results rs ON rs.fixture_id=f.id WHERE f.sport='CRICKET' AND rs.verified=1 AND (? IS NULL OR f.competition=?) AND (? IS NULL OR f.format=?) ORDER BY f.start_time ASC LIMIT 5000").bind(competition,competition,format,format).all();
  const fixtureRows=(fixtureQuery.results||[]) as any[];
  const inningsQuery=await env.DB.prepare("SELECT ci.fixture_id,ci.batting_team,ci.total_runs,ci.total_wickets,ci.legal_balls,f.competition,f.format,f.start_time FROM cricket_innings ci JOIN fixtures f ON f.id=ci.fixture_id JOIN results rs ON rs.fixture_id=f.id WHERE f.sport='CRICKET' AND rs.verified=1 AND (? IS NULL OR f.competition=?) AND (? IS NULL OR f.format=?) ORDER BY f.start_time ASC LIMIT 20000").bind(competition,competition,format,format).all();
  const innings=(inningsQuery.results||[]).map((x:any)=>({fixtureId:String(x.fixture_id),battingTeam:String(x.batting_team),runs:Number(x.total_runs),wickets:Number(x.total_wickets),legalBalls:Number(x.legal_balls),competition:String(x.competition),format:String(x.format),startTime:String(x.start_time)}));
  const fixtures=fixtureRows.map((x:any)=>{let result:any={};try{result=JSON.parse(String(x.result_json||"{}"));}catch{}return {id:String(x.id),competition:String(x.competition),format:String(x.format),startTime:String(x.start_time),homeTeam:String(x.home_team),awayTeam:String(x.away_team),homeScore:x.home_score===null?null:Number(x.home_score),awayScore:x.away_score===null?null:Number(x.away_score),winner:typeof result.winner==="string"?result.winner:null,verified:Number(x.verified)===1};});
  try{const report=runCricketChronologicalBacktest(fixtures,innings,{simulations,minimumPriorInnings});return json({...report,competition:competition||"all stored competitions",format:format||"T20 and ODI",source_rows:{fixtures:fixtures.length,innings:innings.length},note:"Historical backtest only; it does not create live predictions or paper positions."});}
  catch(e){return json({error:(e as Error).message},400);}
 }
 if(path==="/api/cricket/ball-by-ball-analyse"&&request.method==="POST"){
  const b:any=await request.json().catch(()=>({}));
  if(typeof b.fixture_id!=="string")return json({error:"fixture_id is required."},400);
  const fixture:any=await env.DB.prepare("SELECT * FROM fixtures WHERE id=? AND sport='CRICKET'").bind(b.fixture_id).first();
  if(!fixture)return json({error:"Cricket fixture not found."},404);
  const format=String(fixture.format||"").toUpperCase();
  if(!["T20","ODI"].includes(format))return json({error:"Ball-by-ball engine supports T20 and ODI only. Test cricket remains withheld."},422);
  const [homeRows,awayRows]=await Promise.all([
   env.DB.prepare("SELECT cd.total_runs,cd.legal_ball,cd.wicket_json,cd.over_number FROM cricket_deliveries cd JOIN cricket_innings ci ON ci.id=cd.innings_id JOIN fixtures f ON f.id=ci.fixture_id JOIN results rs ON rs.fixture_id=f.id WHERE f.sport='CRICKET' AND f.competition=? AND f.format=? AND f.status='COMPLETED' AND rs.verified=1 AND ci.batting_team=? AND f.start_time<? AND f.id<>? ORDER BY f.start_time DESC LIMIT 20000").bind(fixture.competition,format,fixture.home_team,fixture.start_time,fixture.id).all(),
   env.DB.prepare("SELECT cd.total_runs,cd.legal_ball,cd.wicket_json,cd.over_number FROM cricket_deliveries cd JOIN cricket_innings ci ON ci.id=cd.innings_id JOIN fixtures f ON f.id=ci.fixture_id JOIN results rs ON rs.fixture_id=f.id WHERE f.sport='CRICKET' AND f.competition=? AND f.format=? AND f.status='COMPLETED' AND rs.verified=1 AND ci.batting_team=? AND f.start_time<? AND f.id<>? ORDER BY f.start_time DESC LIMIT 20000").bind(fixture.competition,format,fixture.away_team,fixture.start_time,fixture.id).all()
  ]);
  const convert=(rows:any[])=>rows.map(x=>({runs:Number(x.total_runs),legal:Number(x.legal_ball)===1,wicket:!!x.wicket_json,over:Number(x.over_number)}));
  let output;
  try{output=simulateCricketBallByBall({format:format as "T20"|"ODI",homeBalls:convert((homeRows.results||[]) as any[]),awayBalls:convert((awayRows.results||[]) as any[]),simulations:Number(b.simulations)||20000,seed:Number(b.seed)||20261222,minimumBalls:Number(b.minimum_balls)||500});}
  catch(e){return json({error:(e as Error).message,home_deliveries:(homeRows.results||[]).length,away_deliveries:(awayRows.results||[]).length},422);}
  const runId=id(),now=new Date().toISOString();
  await env.DB.prepare("INSERT INTO prediction_runs(id,run_type,started_at,completed_at,status,model_version,notes) VALUES(?,?,?,?,?,?,?)").bind(runId,"CRICKET_BALL_BY_BALL_SIMULATION",now,now,"COMPLETED",output.modelVersion,JSON.stringify({fixture_id:fixture.id,format,history_cutoff:fixture.start_time})).run();
  const saved=[];
  for(const item of output.probabilities){const pid=id();await env.DB.prepare("INSERT INTO predictions(id,run_id,fixture_id,sport,market,outcome,model_probability,market_probability,final_probability,fair_odds,available_odds,estimated_edge,accepted,rejection_reason,data_quality,model_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(pid,runId,fixture.id,"CRICKET",output.market,item.outcome,item.probability,null,item.probability,item.probability>0?1/item.probability:null,null,null,0,"Experimental ball-by-ball bootstrap; broad phase sampling, no opposition/player/venue/weather/DLS adjustment; not calibrated or approved.","PARTIAL",output.modelVersion,now).run();saved.push(pid);}
  await audit(env,"CRICKET_BALL_BY_BALL_SNAPSHOT_CREATED","run",runId,JSON.stringify({fixture_id:fixture.id,format,home_deliveries:output.homeBallSample,away_deliveries:output.awayBallSample,simulations:output.simulations}));
  return json({run_id:runId,prediction_ids:saved,...output,warning:"Experimental research baseline only; probabilities are not calibrated or approved."});
 }
 if(path==="/api/cricket/advanced-analyse"&&request.method==="POST"){
  const b:any=await request.json().catch(()=>({}));
  if(typeof b.fixture_id!=="string")return json({error:"fixture_id is required."},400);
  const fixture:any=await env.DB.prepare("SELECT * FROM fixtures WHERE id=? AND sport='CRICKET'").bind(b.fixture_id).first();
  if(!fixture)return json({error:"Cricket fixture not found."},404);
  const format=String(fixture.format||"").toUpperCase();
  if(!["T20","ODI"].includes(format))return json({error:"Advanced limited-overs model supports T20 and ODI only. Test cricket is withheld pending multi-innings and time-to-draw modelling."},422);
  const [homeRows,awayRows]=await Promise.all([
   env.DB.prepare("SELECT ci.total_runs,ci.total_wickets,ci.legal_balls FROM cricket_innings ci JOIN fixtures f ON f.id=ci.fixture_id WHERE f.sport='CRICKET' AND f.competition=? AND f.format=? AND f.status='COMPLETED' AND ci.batting_team=? AND f.start_time<? AND f.id<>? ORDER BY f.start_time DESC LIMIT 300").bind(fixture.competition,format,fixture.home_team,fixture.start_time,fixture.id).all(),
   env.DB.prepare("SELECT ci.total_runs,ci.total_wickets,ci.legal_balls FROM cricket_innings ci JOIN fixtures f ON f.id=ci.fixture_id WHERE f.sport='CRICKET' AND f.competition=? AND f.format=? AND f.status='COMPLETED' AND ci.batting_team=? AND f.start_time<? AND f.id<>? ORDER BY f.start_time DESC LIMIT 300").bind(fixture.competition,format,fixture.away_team,fixture.start_time,fixture.id).all()
  ]);
  const convert=(rows:any[])=>rows.map(x=>({runs:Number(x.total_runs),wickets:Number(x.total_wickets),legalBalls:Number(x.legal_balls)}));
  let output;
  try{output=simulateAdvancedCricket({format:format as "T20"|"ODI",homeInnings:convert((homeRows.results||[]) as any[]),awayInnings:convert((awayRows.results||[]) as any[]),simulations:Number(b.simulations)||20000,seed:Number(b.seed)||20261222});}
  catch(e){return json({error:(e as Error).message,home_sample:(homeRows.results||[]).length,away_sample:(awayRows.results||[]).length},422);}
  const runId=id(),now=new Date().toISOString();
  await env.DB.prepare("INSERT INTO prediction_runs(id,run_type,started_at,completed_at,status,model_version,notes) VALUES(?,?,?,?,?,?,?)").bind(runId,"CRICKET_ADVANCED_BOOTSTRAP",now,now,"COMPLETED",output.modelVersion,JSON.stringify({fixture_id:fixture.id,format,history_cutoff:fixture.start_time})).run();
  const saved=[];
  for(const item of output.probabilities){const pid=id();await env.DB.prepare("INSERT INTO predictions(id,run_id,fixture_id,sport,market,outcome,model_probability,market_probability,final_probability,fair_odds,available_odds,estimated_edge,accepted,rejection_reason,data_quality,model_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(pid,runId,fixture.id,"CRICKET",output.market,item.outcome,item.probability,null,item.probability,item.probability>0?1/item.probability:null,null,null,0,"Experimental innings bootstrap; no toss/chase, opposition, venue, player, weather or DLS adjustment; not calibrated or approved.","PARTIAL",output.modelVersion,now).run();saved.push(pid);}
  await audit(env,"CRICKET_ADVANCED_SNAPSHOT_CREATED","run",runId,JSON.stringify({fixture_id:fixture.id,format,home_sample:output.homeSampleSize,away_sample:output.awaySampleSize,simulations:output.simulations}));
  return json({run_id:runId,prediction_ids:saved,...output,warning:"Experimental research baseline only; probabilities are not calibrated or approved."});
 }
 if(path==="/api/cricket/analyse"&&request.method==="POST"){
  const b:any=await request.json();
  if(!b.fixture_id)return json({error:"fixture_id is required."},400);
  const fixture:any=await env.DB.prepare("SELECT * FROM fixtures WHERE id=? AND sport='CRICKET'").bind(b.fixture_id).first();
  if(!fixture)return json({error:"Cricket fixture not found."},404);
  const format=String(fixture.format||"").toUpperCase();
  if(!["T20","ODI"].includes(format))return json({error:"This baseline currently supports T20 and ODI only. Tests and other formats remain withheld pending format-specific validation."},422);
  const [homeRows,awayRows]=await Promise.all([
   env.DB.prepare("SELECT ci.total_runs FROM cricket_innings ci JOIN fixtures f ON f.id=ci.fixture_id WHERE f.sport='CRICKET' AND f.competition=? AND f.format=? AND f.status='COMPLETED' AND ci.batting_team=? AND f.id<>? ORDER BY f.start_time DESC LIMIT 300").bind(fixture.competition,format,fixture.home_team,fixture.id).all(),
   env.DB.prepare("SELECT ci.total_runs FROM cricket_innings ci JOIN fixtures f ON f.id=ci.fixture_id WHERE f.sport='CRICKET' AND f.competition=? AND f.format=? AND f.status='COMPLETED' AND ci.batting_team=? AND f.id<>? ORDER BY f.start_time DESC LIMIT 300").bind(fixture.competition,format,fixture.away_team,fixture.id).all()
  ]);
  let output;
  try{output=simulateCricketMatch({homeScores:(homeRows.results||[]).map((x:any)=>Number(x.total_runs)),awayScores:(awayRows.results||[]).map((x:any)=>Number(x.total_runs)),simulations:Number(b.simulations)||20000,seed:Number(b.seed)||20261222});}
  catch(e){return json({error:(e as Error).message,home_innings:(homeRows.results||[]).length,away_innings:(awayRows.results||[]).length},422);}
  const runId=id(),now=new Date().toISOString();
  await env.DB.prepare("INSERT INTO prediction_runs(id,run_type,started_at,completed_at,status,model_version,notes) VALUES(?,?,?,?,?,?,?)").bind(runId,"CRICKET_EMPIRICAL_SIMULATION",now,now,"COMPLETED",output.modelVersion,output.method).run();
  const saved=[];
  for(const item of output.probabilities){
   const predId=id();
   await env.DB.prepare("INSERT INTO predictions(id,run_id,fixture_id,sport,market,outcome,model_probability,market_probability,final_probability,fair_odds,available_odds,estimated_edge,accepted,rejection_reason,data_quality,model_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(predId,runId,fixture.id,"CRICKET",output.market,item.outcome,item.probability,null,item.probability,item.probability>0?1/item.probability:null,null,null,0,"Experimental historical bootstrap; not calibrated or approved.", "PARTIAL",output.modelVersion,now).run();
   saved.push(predId);
  }
  await audit(env,"CRICKET_SIMULATION_SNAPSHOT_CREATED","run",runId,JSON.stringify({fixture_id:fixture.id,format,home_sample:output.homeSampleSize,away_sample:output.awaySampleSize,simulations:output.simulations}));
  return json({run_id:runId,prediction_ids:saved,...output,warning:"Experimental research baseline only; not calibrated, not an actionable recommendation, and not a production-quality cricket forecast."});
 }

 if(path==="/api/football/advanced-analyse"&&request.method==="POST"){
  const b:any=await request.json().catch(()=>({}));
  const fixture:any=await env.DB.prepare("SELECT * FROM fixtures WHERE id=? AND sport='FOOTBALL'").bind(b.fixture_id).first();
  if(!fixture)return json({error:"Football fixture not found."},404);
  const history=await env.DB.prepare("SELECT f.id,f.start_time,f.home_team,f.away_team,rs.home_score,rs.away_score,t.team_name,t.xg_for,opp.xg_for AS opponent_xg_for FROM fixtures f JOIN results rs ON rs.fixture_id=f.id JOIN team_match_stats t ON t.fixture_id=f.id AND t.source='STATSBOMB_OPEN_DATA' LEFT JOIN team_match_stats opp ON opp.fixture_id=f.id AND opp.source=t.source AND opp.team_name<>t.team_name WHERE f.sport='FOOTBALL' AND f.competition=? AND f.status='COMPLETED' AND rs.verified=1 AND f.start_time<? ORDER BY f.start_time DESC LIMIT 2000").bind(fixture.competition,fixture.start_time).all();
  const rows=(history.results||[]) as any[];
  const byFixture=new Map<string,any[]>();for(const row of rows){const a=byFixture.get(String(row.id))||[];a.push(row);byFixture.set(String(row.id),a);}
  const home:any[]=[],away:any[]=[],leagueHomeXg:number[]=[],leagueAwayXg:number[]=[],leagueHomeGoals:number[]=[],leagueAwayGoals:number[]=[];
  for(const pair of byFixture.values()){
   const h=pair.find(x=>x.team_name===pair[0].home_team),a=pair.find(x=>x.team_name===pair[0].away_team);if(!h||!a)continue;
   leagueHomeXg.push(Number(h.xg_for)||0);leagueAwayXg.push(Number(a.xg_for)||0);leagueHomeGoals.push(Number(h.home_score)||0);leagueAwayGoals.push(Number(a.away_score)||0);
   const add=(dest:any[],row:any,venue:"HOME"|"AWAY",gf:number,ga:number)=>dest.push({venue,xgFor:row.xg_for===null?null:Number(row.xg_for),xgAgainst:row.opponent_xg_for===null?null:Number(row.opponent_xg_for),goalsFor:gf,goalsAgainst:ga});
   add(home,h,"HOME",Number(h.home_score),Number(h.away_score));add(away,a,"AWAY",Number(a.away_score),Number(a.home_score));
  }
  const avg=(xs:number[])=>xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:0;
  try{
   const rates=estimateExpectedGoals({home,away,leagueHomeGoals:avg(leagueHomeGoals),leagueAwayGoals:avg(leagueAwayGoals),leagueHomeXg:avg(leagueHomeXg),leagueAwayXg:avg(leagueAwayXg)});
   const matrix=dixonColesScoreMatrix(rates.lambdaHome,rates.lambdaAway),derived=deriveAdvancedMarkets(matrix),handicaps=deriveHandicapMarkets(matrix);
   const runId=id(),now=new Date().toISOString(),version="football-xg-dixon-coles-0.1.0";
   await env.DB.prepare("INSERT INTO prediction_runs(id,run_type,started_at,completed_at,status,model_version,notes) VALUES(?,?,?,?,?,?,?)").bind(runId,"ADVANCED_FOOTBALL_ANALYSIS",now,now,"COMPLETED",version,JSON.stringify({fixture_id:fixture.id,method:rates.method,history_cutoff:fixture.start_time})).run();
   const saved=[];
   for(const market of [...derived.markets,...handicaps])for(const outcome of market.outcomes){const pid=id();await env.DB.prepare("INSERT INTO predictions(id,run_id,fixture_id,sport,market,outcome,model_probability,market_probability,final_probability,fair_odds,available_odds,estimated_edge,accepted,rejection_reason,data_quality,model_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(pid,runId,fixture.id,"FOOTBALL",market.market,outcome.outcome,outcome.probability,null,outcome.probability,1/outcome.probability,null,null,0,"Experimental advanced model; pending chronological calibration and market validation.",fixture.data_quality,version,now).run();saved.push(pid);}
   return json({run_id:runId,prediction_ids:saved,model_version:version,expected_goals:{home:rates.lambdaHome,away:rates.lambdaAway},history:{home_matches:rates.homeMatches,away_matches:rates.awayMatches},markets:[...derived.markets,...handicaps],top_correct_scores:derived.topCorrectScores,method:rates.method,handicap_lines:{asian:[-1.5,-0.5,0.5,1.5],european:[-1,0,1]},withheld_markets:["PLAYER_PROPS"],warning:"Experimental research snapshot only. No point-in-time injuries, lineups or player availability are included; not calibrated or approved."});
  }catch(e){return json({error:(e as Error).message,history_rows:rows.length},422)}
 }
 if(path==="/api/analyse"&&request.method==="POST"){
  const b:any=await request.json();const fixture:any=await env.DB.prepare("SELECT * FROM fixtures WHERE id=?").bind(b.fixture_id).first();if(!fixture)return json({error:"Fixture not found."},404);
  if(fixture.sport!=="FOOTBALL")return json({error:"Cricket forecast withheld: format-specific ball-by-ball data and a validated cricket model are not configured. No unsupported probability was generated."},422);
  let outputs;try{outputs=footballProbabilities(Number(b.lambdaHome),Number(b.lambdaAway));}catch(e){return json({error:(e as Error).message},400);}
  const runId=id(),now=new Date().toISOString(),version="football-poisson-baseline-0.1.0";
  await env.DB.prepare("INSERT INTO prediction_runs(id,run_type,started_at,completed_at,status,model_version,notes) VALUES(?,?,?,?,?,?,?)").bind(runId,"MANUAL_ANALYSIS",now,now,"COMPLETED",version,"User-entered expected-goals baseline; immutable snapshot.").run();
  const prices=await env.DB.prepare("SELECT market,outcome,decimal_odds FROM market_prices WHERE fixture_id=? ORDER BY captured_at DESC").bind(fixture.id).all();
  const priceRows:any[]=prices.results||[];
  const byMarket:Record<string,any[]>={};for(const p of priceRows){byMarket[p.market]??=[];if(!byMarket[p.market].some(x=>x.outcome===p.outcome))byMarket[p.market].push(p);}
  const saved=[];
  for(const out of outputs){
   const group=byMarket[out.market]||[];const match=group.find(p=>p.outcome===out.outcome);let marketP:number|null=null;
   if(group.length>=2){const raw=group.map(x=>1/Number(x.decimal_odds)),sum=raw.reduce((a,b)=>a+b,0);marketP=raw[group.indexOf(match||group[0])]/sum;if(!match)marketP=null;}
   const finalP=marketP===null?out.probability:0.5*out.probability+0.5*marketP;
   const predId=id();await env.DB.prepare("INSERT INTO predictions(id,run_id,fixture_id,sport,market,outcome,model_probability,market_probability,final_probability,fair_odds,available_odds,estimated_edge,accepted,rejection_reason,data_quality,model_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(predId,runId,fixture.id,fixture.sport,out.market,out.outcome,out.probability,marketP,finalP,1/finalP,match?match.decimal_odds:null,match?finalP*match.decimal_odds-1:null,0,marketP===null?"No complete matching market snapshot; model-only estimate.":"Research estimate; not an actionable recommendation.",fixture.data_quality,version,now).run();saved.push(predId);
  }
  await audit(env,"PREDICTION_SNAPSHOT_CREATED","run",runId,`Stored ${saved.length} outcomes`);return json({run_id:runId,prediction_ids:saved,model_version:version,warning:"Baseline model only. Market blend uses a fixed 50/50 weight and is not trained."});
 }
 if(path==="/api/predictions"&&request.method==="GET"){const r=await env.DB.prepare("SELECT * FROM predictions ORDER BY created_at DESC LIMIT 500").all();return json({predictions:r.results});}
 if(path==="/api/backtest/football"&&request.method==="POST"){
  const b:any=await request.json();
  if(typeof b.competition!=="string"||!b.competition.trim())return json({error:"A competition name is required."},400);
  const from=b.from===undefined?undefined:String(b.from),to=b.to===undefined?undefined:String(b.to);
  if((from&&!Number.isFinite(Date.parse(from)))||(to&&!Number.isFinite(Date.parse(to))))return json({error:"from and to must be valid ISO date timestamps."},400);
  if(from&&to&&from>=to)return json({error:"from must be earlier than to."},400);
  const minTeam=Number(b.min_team_matches??3),minLeague=Number(b.min_league_matches??12);
  if(!Number.isInteger(minTeam)||minTeam<1||minTeam>30||!Number.isInteger(minLeague)||minLeague<1||minLeague>500)return json({error:"History thresholds are outside allowed bounds."},400);
  const q=await env.DB.prepare("SELECT f.id AS fixture_id,f.competition,f.start_time,f.home_team,f.away_team,rs.home_score,rs.away_score FROM fixtures f JOIN results rs ON rs.fixture_id=f.id WHERE f.sport='FOOTBALL' AND f.status='COMPLETED' AND rs.verified=1 AND rs.home_score IS NOT NULL AND rs.away_score IS NOT NULL AND f.competition=? ORDER BY f.start_time ASC,f.id ASC LIMIT 5000").bind(b.competition.trim()).all();
  const matches=(q.results||[]).map((x:any)=>({fixture_id:String(x.fixture_id),competition:String(x.competition),start_time:String(x.start_time),home_team:String(x.home_team),away_team:String(x.away_team),home_score:Number(x.home_score),away_score:Number(x.away_score)}));
  const result=runChronologicalBacktest(matches,{from,to,minTeamMatches:minTeam,minLeagueMatches:minLeague});
  return json({...result,source_rows:matches.length,competition:b.competition.trim(),warning:"Experimental historical baseline only. It uses past goals, not point-in-time xG, lineups, injuries or odds; metrics do not establish predictive edge."});
 }
 if(path==="/api/benchmark/markets"&&request.method==="GET"){
  const [priceQuery,forecastQuery]=await Promise.all([
   env.DB.prepare("SELECT mp.fixture_id,mp.market,mp.outcome,mp.decimal_odds,mp.source,mp.captured_at,f.start_time,rs.home_score,rs.away_score FROM market_prices mp JOIN fixtures f ON f.id=mp.fixture_id JOIN results rs ON rs.fixture_id=f.id WHERE f.sport='FOOTBALL' AND rs.verified=1 AND rs.home_score IS NOT NULL AND rs.away_score IS NOT NULL AND mp.captured_at < f.start_time ORDER BY mp.captured_at DESC LIMIT 50000").all(),
   env.DB.prepare("SELECT p.fixture_id,p.market,p.outcome,p.final_probability AS probability,p.model_version,p.run_id,p.created_at,f.start_time,rs.home_score,rs.away_score FROM predictions p JOIN fixtures f ON f.id=p.fixture_id JOIN results rs ON rs.fixture_id=f.id WHERE f.sport='FOOTBALL' AND rs.verified=1 AND rs.home_score IS NOT NULL AND rs.away_score IS NOT NULL AND p.created_at < f.start_time ORDER BY p.created_at DESC LIMIT 50000").all()
  ]);
  const prices=(priceQuery.results||[]).map((x:any)=>({fixture_id:String(x.fixture_id),market:String(x.market),outcome:String(x.outcome),decimal_odds:Number(x.decimal_odds),source:String(x.source),captured_at:String(x.captured_at),start_time:String(x.start_time),home_score:x.home_score===null?null:Number(x.home_score),away_score:x.away_score===null?null:Number(x.away_score)}));
  const forecasts=(forecastQuery.results||[]).map((x:any)=>({fixture_id:String(x.fixture_id),market:String(x.market),outcome:String(x.outcome),probability:x.probability===null?null:Number(x.probability),model_version:String(x.model_version),run_id:String(x.run_id),created_at:String(x.created_at),start_time:String(x.start_time),home_score:x.home_score===null?null:Number(x.home_score),away_score:x.away_score===null?null:Number(x.away_score)}));
  const result=benchmarkMarkets(prices,forecasts);
  return json({...result,source_rows:{market_prices:prices.length,forecast_rows:forecasts.length},note:"Only stored, verified, strictly pre-kickoff records are used. Missing historical market prices are not reconstructed."});
 }
 if(path==="/api/learning/diagnostics"&&request.method==="GET"){
  const market=url.searchParams.get("market")||"1X2",modelVersion=url.searchParams.get("model_version");
  const cricket=market==="CRICKET_MATCH_WIN";
  if(!["1X2","OVER_2_5","BTTS","CRICKET_MATCH_WIN"].includes(market))return json({error:"Supported markets: 1X2, OVER_2_5, BTTS, CRICKET_MATCH_WIN."},400);
  const sport=cricket?"CRICKET":"FOOTBALL";
  const rows=await env.DB.prepare("SELECT p.fixture_id,p.run_id,p.sport,p.market,p.outcome,p.final_probability,p.model_version,f.start_time,f.home_team,f.away_team,rs.home_score,rs.away_score,rs.result_json FROM predictions p JOIN fixtures f ON f.id=p.fixture_id JOIN results rs ON rs.fixture_id=f.id WHERE rs.verified=1 AND p.created_at<f.start_time AND f.sport=? AND p.market=? AND (? IS NULL OR p.model_version=?) ORDER BY f.start_time ASC,p.created_at ASC LIMIT 50000").bind(sport,market,modelVersion,modelVersion).all();
  const data=(rows.results||[]).map((x:any)=>({fixture_id:String(x.fixture_id),run_id:String(x.run_id),sport:String(x.sport),market:String(x.market),outcome:String(x.outcome),final_probability:x.final_probability===null?null:Number(x.final_probability),model_version:String(x.model_version),start_time:String(x.start_time),home_score:x.home_score===null?null:Number(x.home_score),away_score:x.away_score===null?null:Number(x.away_score),actual_outcome:(()=>{if(!cricket)return null;try{const winner=JSON.parse(String(x.result_json||"{}")).winner;return winner===String(x.home_team)?"HOME":winner===String(x.away_team)?"AWAY":null;}catch{return null;}})()}));
  return json({sport,market,model_version:modelVersion,calibration:calibrationBins(data),eligible_rows:data.length,scope:sport+" only; verified results and strictly pre-kickoff snapshots.",note:"Reliability bins are descriptive diagnostics, not a recalibration transform."});
 }
 if(path==="/api/admin/models/validate"&&request.method==="POST"){
  if(!env.INGESTION_TOKEN||request.headers.get("authorization")!=="Bearer "+env.INGESTION_TOKEN)return json({error:"Unauthorized."},401);
  const b:any=await request.json().catch(()=>({})),market=String(b.market||"1X2"),candidate=String(b.candidate_version||""),baseline=String(b.baseline_version||""),minimum=Number(b.minimum_fixtures)||100;
  const cricket=market==="CRICKET_MATCH_WIN",sport=cricket?"CRICKET":"FOOTBALL";
  if(!candidate||!baseline||candidate===baseline||!["1X2","OVER_2_5","BTTS","CRICKET_MATCH_WIN"].includes(market)||!Number.isInteger(minimum)||minimum<100||minimum>10000)return json({error:"Distinct candidate_version and baseline_version, supported market, and minimum_fixtures from 100 to 10,000 are required."},400);
  const q=await env.DB.prepare("SELECT p.fixture_id,p.run_id,p.sport,p.market,p.outcome,p.final_probability,p.model_version,f.start_time,f.home_team,f.away_team,rs.home_score,rs.away_score,rs.result_json FROM predictions p JOIN fixtures f ON f.id=p.fixture_id JOIN results rs ON rs.fixture_id=f.id WHERE rs.verified=1 AND p.created_at<f.start_time AND f.sport=? AND p.market=? AND p.model_version IN (?,?) AND p.created_at=(SELECT MAX(p2.created_at) FROM predictions p2 WHERE p2.fixture_id=p.fixture_id AND p2.market=p.market AND p2.model_version=p.model_version AND p2.created_at<f.start_time) ORDER BY f.start_time ASC LIMIT 50000").bind(sport,market,candidate,baseline).all();
  const rows=(q.results||[]).map((x:any)=>({fixture_id:String(x.fixture_id),run_id:String(x.run_id),sport:String(x.sport),market:String(x.market),outcome:String(x.outcome),final_probability:x.final_probability===null?null:Number(x.final_probability),model_version:String(x.model_version),start_time:String(x.start_time),home_score:x.home_score===null?null:Number(x.home_score),away_score:x.away_score===null?null:Number(x.away_score),actual_outcome:(()=>{if(!cricket)return null;try{const winner=JSON.parse(String(x.result_json||"{}")).winner;return winner===null||winner===undefined?null:winner===String((x as any).home_team)?"HOME":winner===String((x as any).away_team)?"AWAY":null;}catch{return null;}})()}));
  let result;try{result=compareModelRows(rows,market,candidate,baseline,minimum);}catch(e){return json({error:(e as Error).message},422);}
  const validationId=id(),created=new Date().toISOString();
  await env.DB.prepare("INSERT INTO model_validation_runs(id,candidate_version,baseline_version,sport,market,sample_size,candidate_brier,baseline_brier,candidate_log_loss,baseline_log_loss,candidate_wins,validation_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(validationId,candidate,baseline,sport,market,result.pairedFixtures,result.candidateBrier,result.baselineBrier,result.candidateLogLoss,result.baselineLogLoss,result.candidateWins?1:0,JSON.stringify(result),created).run();
  return json({validation_id:validationId,...result,sport,promotion:"No automatic promotion. Operator review and explicit governance action are still required.",eligibility:"paired verified outcomes; latest strictly pre-kickoff snapshot per fixture/model."});
 }
 if(path==="/api/metrics"&&request.method==="GET"){
  const r=await env.DB.prepare("SELECT p.fixture_id,p.run_id,p.sport,p.market,p.outcome,p.final_probability,p.model_version,f.start_time,rs.home_score,rs.away_score FROM predictions p JOIN fixtures f ON f.id=p.fixture_id JOIN results rs ON rs.fixture_id=p.fixture_id WHERE rs.verified=1 AND p.created_at < f.start_time ORDER BY f.start_time DESC LIMIT 50000").all();
  const rows=(r.results||[]) as any[];
  const metrics=evaluateRows(rows.map(x=>({fixture_id:String(x.fixture_id),run_id:String(x.run_id),sport:String(x.sport),market:String(x.market),outcome:String(x.outcome),final_probability:x.final_probability===null?null:Number(x.final_probability),model_version:String(x.model_version),start_time:String(x.start_time),home_score:x.home_score===null?null:Number(x.home_score),away_score:x.away_score===null?null:Number(x.away_score)})));
  return json({metrics,eligible_prediction_rows:rows.length,eligibility:"verified results and snapshots created strictly before kickoff",note:"Football 1X2, Over/Under 2.5 and BTTS only. Cricket and unsupported markets are withheld."});
 }
 if(path==="/api/paper/record"&&request.method==="POST"){
  const b:any=await request.json();if(!b.prediction_id||!Number.isFinite(b.simulated_stake)||b.simulated_stake<=0||!Number.isFinite(b.simulated_odds)||b.simulated_odds<=1)return json({error:"Prediction, positive simulated stake and decimal odds > 1 required."},400);
  const p=await env.DB.prepare("SELECT id FROM predictions WHERE id=?").bind(b.prediction_id).first();if(!p)return json({error:"Prediction not found."},404);
  const pid=id();await env.DB.prepare("INSERT INTO paper_positions(id,prediction_id,simulated_stake,simulated_odds) VALUES(?,?,?,?)").bind(pid,b.prediction_id,b.simulated_stake,b.simulated_odds).run();return json({paper_position_id:pid,real_money:false});
 }
 if(path==="/api/ai/explain"&&request.method==="POST"){
  const raw=await request.text();if(raw.length>26000)return json({error:"Request body exceeds 26 KB."},413);
  let b:any;try{b=JSON.parse(raw)}catch{return json({error:"Invalid JSON."},400)}
  if(!["fixture","prediction_run","metrics"].includes(b.subject_type)||!b.facts||typeof b.facts!=="object"||Array.isArray(b.facts))return json({error:"subject_type and a facts object are required."},400);
  try{
   const result=await explainWithOpenRouter(env,{subject_type:b.subject_type,subject_id:typeof b.subject_id==="string"?b.subject_id:undefined,facts:b.facts});
   const explanationId=id(),created=new Date().toISOString();
   await env.DB.prepare("INSERT INTO ai_explanations(id,subject_type,subject_id,provider,model,prompt_version,input_hash,explanation,created_at) VALUES(?,?,?,?,?,?,?,?,?)")
    .bind(explanationId,b.subject_type,b.subject_id||null,result.provider,result.model,result.promptVersion,result.inputHash,result.explanation,created).run();
   return json({id:explanationId,...result,role:"explanation-only",note:"AI does not calculate or alter model probabilities."});
  }catch(e){return json({error:(e as Error).message},503)}
 }
 if(path==="/api/admin/ingestion-targets"&&request.method==="GET"){
  if(!env.INGESTION_TOKEN||request.headers.get("authorization")!=="Bearer "+env.INGESTION_TOKEN)return json({error:"Unauthorized."},401);
  const rows=await env.DB.prepare("SELECT * FROM ingestion_targets ORDER BY active DESC,last_run_at ASC").all();
  return json({targets:rows.results||[],policy:"One configured target page is imported per Dublin-local 02:00 slot; page size is capped at ten."});
 }
 if(path==="/api/admin/ingestion-targets"&&request.method==="POST"){
  if(!env.INGESTION_TOKEN||request.headers.get("authorization")!=="Bearer "+env.INGESTION_TOKEN)return json({error:"Unauthorized."},401);
  const b:any=await request.json().catch(()=>({}));
  const competition=Number(b.competition_id),season=Number(b.season_id),pageSize=Number(b.page_size??5),active=b.active===undefined?true:b.active;
  if(!Number.isSafeInteger(competition)||competition<1||!Number.isSafeInteger(season)||season<1||!Number.isInteger(pageSize)||pageSize<1||pageSize>10||typeof active!=="boolean")return json({error:"Positive integer competition_id and season_id, page_size 1–10 and boolean active are required."},400);
  const now=new Date().toISOString(),targetId=id();
  await env.DB.prepare("INSERT INTO ingestion_targets(id,source,competition_id,season_id,active,page_size,created_at,updated_at) VALUES(?,'STATSBOMB_OPEN_DATA',?,?,?,?,?,?) ON CONFLICT(source,competition_id,season_id) DO UPDATE SET active=excluded.active,page_size=excluded.page_size,updated_at=excluded.updated_at")
   .bind(targetId,String(competition),String(season),active?1:0,pageSize,now,now).run();
  const saved=await env.DB.prepare("SELECT * FROM ingestion_targets WHERE source='STATSBOMB_OPEN_DATA' AND competition_id=? AND season_id=?").bind(String(competition),String(season)).first();
  return json({ok:true,target:saved,note:"The next daily ingestion slot will process one bounded page. No full-history import is started by this configuration call."});
 }
 if(path==="/api/data/health"&&request.method==="GET"){
  const rows=await env.DB.prepare("SELECT source,last_success_at,last_failure_at,last_error,consecutive_failures,updated_at FROM source_health ORDER BY source").all();
  const imports=await env.DB.prepare("SELECT source,status,started_at,completed_at,records_seen,records_imported,records_skipped,error FROM data_imports ORDER BY started_at DESC LIMIT 20").all();
  return json({sources:rows.results||[],recentImports:imports.results||[],coverageNote:"Source health reflects recorded imports only; it is not proof of complete league coverage."});
 }
 if(path==="/api/admin/models/candidate"&&request.method==="POST"){
  if(!env.INGESTION_TOKEN||request.headers.get("authorization")!=="Bearer "+env.INGESTION_TOKEN)return json({error:"Unauthorized."},401);
  const b:any=await request.json().catch(()=>({}));
  if(typeof b.model_version!=="string"||!b.model_version.trim()||typeof b.sport!=="string"||typeof b.market_family!=="string"||!b.validation||typeof b.validation!=="object")return json({error:"model_version, sport, market_family and validation evidence are required."},400);
  const now=new Date().toISOString();
  await env.DB.prepare("INSERT INTO model_registry(model_version,sport,market_family,status,validation_json,created_at) VALUES(?,?,?,'CANDIDATE',?,?)")
   .bind(b.model_version.trim(),b.sport.toUpperCase(),b.market_family.toUpperCase(),JSON.stringify(b.validation),now).run();
  return json({ok:true,status:"CANDIDATE",note:"Candidate registered only. No automatic promotion or production model switch occurs."});
 }
 if(path==="/api/admin/models/approve"&&request.method==="POST"){
  if(!env.INGESTION_TOKEN||request.headers.get("authorization")!=="Bearer "+env.INGESTION_TOKEN)return json({error:"Unauthorized."},401);
  const b:any=await request.json().catch(()=>({}));
  if(typeof b.model_version!=="string"||!b.model_version.trim()||typeof b.baseline_version!=="string"||!b.baseline_version.trim()||typeof b.sport!=="string"||typeof b.market!=="string")return json({error:"model_version, baseline_version, sport and market are required."},400);
  const sport=b.sport.toUpperCase(),market=b.market.toUpperCase(),version=b.model_version.trim(),baseline=b.baseline_version.trim();
  if(!["FOOTBALL","CRICKET"].includes(sport)||!["1X2","OVER_2_5","BTTS","CRICKET_MATCH_WIN"].includes(market)||(sport==="CRICKET")!==(market==="CRICKET_MATCH_WIN"))return json({error:"Unsupported sport/market combination."},400);
  if(version===baseline)return json({error:"Candidate and baseline versions must differ."},400);
  const candidate=await env.DB.prepare("SELECT model_version,sport,market_family,status FROM model_registry WHERE model_version=?").bind(version).first() as any;
  if(!candidate||candidate.sport!==sport||candidate.market_family!==market||candidate.status!=="CANDIDATE")return json({error:"The requested model must exist as a CANDIDATE for this exact sport and market."},409);
  const evidence=await env.DB.prepare("SELECT id,sample_size,candidate_wins,candidate_brier,baseline_brier,candidate_log_loss,baseline_log_loss,created_at FROM model_validation_runs WHERE candidate_version=? AND baseline_version=? AND sport=? AND market=? ORDER BY created_at DESC LIMIT 1").bind(version,baseline,sport,market).first() as any;
  if(!isPromotionEligible(candidate,evidence,version,baseline,sport,market))return json({error:"Approval requires a matching candidate and recorded paired validation win on both Brier and log loss with at least 100 fixtures against the specified baseline."},409);
  const approved=await env.DB.prepare("SELECT model_version FROM model_registry WHERE sport=? AND market_family=? AND status='APPROVED'").bind(sport,market).all();
  const now=new Date().toISOString();
  const statements=[...(approved.results||[]).map((x:any)=>env.DB.prepare("UPDATE model_registry SET status='RETIRED' WHERE model_version=? AND status='APPROVED'").bind(x.model_version)),env.DB.prepare("UPDATE model_registry SET status='APPROVED',promoted_at=? WHERE model_version=? AND status='CANDIDATE'").bind(now,version),env.DB.prepare("INSERT INTO audit_log(id,action,entity_type,entity_id,detail) VALUES(?,?,?,?,?)").bind(id(),"MODEL_APPROVED","model",version,JSON.stringify({sport,market,baseline,validation_id:evidence.id,sample_size:evidence.sample_size}))];
  await env.DB.batch(statements);
  return json({ok:true,model_version:version,status:"APPROVED",retired:(approved.results||[]).map((x:any)=>x.model_version),validation:{id:evidence.id,sample_size:evidence.sample_size,candidate_brier:evidence.candidate_brier,baseline_brier:evidence.baseline_brier,candidate_log_loss:evidence.candidate_log_loss,baseline_log_loss:evidence.baseline_log_loss},note:"This updates the auditable model registry only. It does not change forecast-engine routing or deploy code."});
 }
 if(path==="/api/models/validation-history"&&request.method==="GET"){
  const sport=url.searchParams.get("sport"),market=url.searchParams.get("market"),limit=Math.min(100,Math.max(1,Number(url.searchParams.get("limit"))||20));
  if(sport&&!["FOOTBALL","CRICKET"].includes(sport))return json({error:"sport must be FOOTBALL or CRICKET."},400);
  const rows=await env.DB.prepare("SELECT id,candidate_version,baseline_version,sport,market,sample_size,candidate_brier,baseline_brier,candidate_log_loss,baseline_log_loss,candidate_wins,created_at FROM model_validation_runs WHERE (? IS NULL OR sport=?) AND (? IS NULL OR market=?) ORDER BY created_at DESC LIMIT ?").bind(sport,sport,market,market,limit).all();
  return json({runs:rows.results||[],note:"Historical validation records only; candidate_wins means both Brier score and log loss improved. No model is promoted automatically."});
 }
 if(path==="/api/admin/models"&&request.method==="GET"){
  const rows=await env.DB.prepare("SELECT * FROM model_registry ORDER BY created_at DESC LIMIT 100").all();return json({models:rows.results||[]});
 }

 if(path==="/api/betfair/mappings"&&(request.method==="GET"||request.method==="POST")){
  if(!env.INGESTION_TOKEN||request.headers.get("authorization")!=="Bearer "+env.INGESTION_TOKEN)return json({error:"Unauthorized."},401);
  if(request.method==="GET"){const q=await env.DB.prepare("SELECT * FROM betfair_market_links ORDER BY updated_at DESC LIMIT 500").all();return json({mappings:q.results||[]});}
  const b:any=await request.json().catch(()=>({}));
  const fixture=await env.DB.prepare("SELECT id FROM fixtures WHERE id=? AND sport='FOOTBALL'").bind(b.fixture_id).first();
  const allowed=["MATCH_ODDS","OVER_UNDER_25","BOTH_TEAMS_TO_SCORE"];
  if(!fixture||typeof b.event_id!=="string"||typeof b.market_id!=="string"||!allowed.includes(b.market_type)||!b.selection_map||typeof b.selection_map!=="object"||Array.isArray(b.selection_map))return json({error:"Valid football fixture, event_id, market_id, market_type and selection_map are required."},400);
  const pairs=Object.entries(b.selection_map as Record<string,unknown>);
  if(!pairs.length||pairs.length>10||pairs.some(([k,v])=>!/^\\d+$/.test(k)||typeof v!=="string"||!v.trim()))return json({error:"selection_map must contain 1–10 numeric selection IDs mapped to outcome labels."},400);
  const now=new Date().toISOString(),linkId=id();
  await env.DB.prepare("INSERT INTO betfair_market_links(id,fixture_id,event_id,market_id,market_type,selection_map_json,mapping_status,created_at,updated_at) VALUES(?,?,?,?,?,?,'CONFIRMED',?,?) ON CONFLICT(fixture_id,market_id) DO UPDATE SET event_id=excluded.event_id,market_type=excluded.market_type,selection_map_json=excluded.selection_map_json,mapping_status='CONFIRMED',updated_at=excluded.updated_at")
   .bind(linkId,b.fixture_id,b.event_id,b.market_id,b.market_type,JSON.stringify(b.selection_map),now,now).run();
  return json({ok:true,note:"Mapping saved as operator-confirmed. Verify each selection ID and outcome before capture."});
 }
 if(path==="/api/betfair/capture"&&request.method==="POST"){
  const b:any=await request.json().catch(()=>({}));if(typeof b.fixture_id!=="string")return json({error:"fixture_id is required."},400);
  try{return json(await captureBetfairFixture(env,b.fixture_id));}catch(e){return json({error:(e as Error).message},503)}
 }
 if(path==="/api/betfair/history"&&request.method==="GET"){
  const fixtureId=url.searchParams.get("fixture_id");if(!fixtureId)return json({error:"fixture_id is required."},400);
  const limit=Math.min(500,Math.max(1,Number(url.searchParams.get("limit"))||100));
  const q=await env.DB.prepare("SELECT market,outcome,decimal_odds,source,captured_at,market_id,selection_id,market_status,total_matched FROM market_prices WHERE fixture_id=? AND source='BETFAIR' ORDER BY captured_at DESC LIMIT ?").bind(fixtureId,limit).all();
  return json({fixture_id:fixtureId,snapshots:q.results||[],chronological_order:"newest-first"});
 }

 if(path==="/api/betfair/snapshot"&&request.method==="POST"){
  const b:any=await request.json().catch(()=>({}));if(typeof b.fixture_id!=="string")return json({error:"fixture_id is required."},400);
  const fixture:any=await env.DB.prepare("SELECT * FROM fixtures WHERE id=? AND sport='FOOTBALL'").bind(b.fixture_id).first();
  if(!fixture)return json({error:"Football fixture not found."},404);
  try{
   const markets:any[]=await listMarketCatalogue(env,{textQuery:String(fixture.home_team),marketStartTime:{from:new Date().toISOString()},marketTypeCodes:["MATCH_ODDS","OVER_UNDER_25","BOTH_TEAMS_TO_SCORE"]});
   const matched=markets.filter(m=>{const name=String(m.event?.name||"").toLowerCase();return name.includes(String(fixture.home_team).toLowerCase())&&name.includes(String(fixture.away_team).toLowerCase());});
   if(!matched.length)return json({fixture_id:fixture.id,captured:0,unmatched:markets.length,note:"No unambiguous Betfair event matched both team names; no prices were stored."},200);
   const books:any[]=await listMarketBook(env,matched.map(m=>String(m.marketId)));
   const byId=new Map(books.map(x=>[String(x.marketId),x]));let captured=0;
   for(const market of matched){
    const book:any=byId.get(String(market.marketId));if(!book)continue;
    const type=String(market.description?.marketType||"").toUpperCase();
    const marketName=type==="MATCH_ODDS"?"1X2":type==="OVER_UNDER_25"?"OVER_2_5":type==="BOTH_TEAMS_TO_SCORE"?"BTTS":null;if(!marketName)continue;
    for(const runner of book.runners||[]){
     const catalogueRunner=(market.runners||[]).find((x:any)=>String(x.selectionId)===String(runner.selectionId));
     const runnerName=String(catalogueRunner?.runnerName||"");let outcome:string|null=null;
     if(marketName==="1X2"){if(runnerName.toLowerCase()===String(fixture.home_team).toLowerCase())outcome="HOME";else if(runnerName.toLowerCase()===String(fixture.away_team).toLowerCase())outcome="AWAY";else if(runnerName.toLowerCase()==="the draw")outcome="DRAW";}
     else if(marketName==="OVER_2_5")outcome=/over/i.test(runnerName)?"OVER":/under/i.test(runnerName)?"UNDER":null;
     else outcome=/yes/i.test(runnerName)?"YES":/no/i.test(runnerName)?"NO":null;
     const price=runner.ex?.availableToBack?.[0]?.price;if(!outcome||!Number.isFinite(Number(price))||Number(price)<=1)continue;
     await env.DB.prepare("INSERT INTO market_prices(id,fixture_id,market,outcome,decimal_odds,source,captured_at,market_id,selection_id,market_status,total_matched) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id(),fixture.id,marketName,outcome,Number(price),"BETFAIR",new Date().toISOString(),String(market.marketId),String(runner.selectionId),String(book.status||"UNKNOWN"),Number(book.totalMatched)||null).run();captured++;
    }
   }
   return json({fixture_id:fixture.id,markets_matched:matched.length,captured,source:"BETFAIR",mode:"read-only",warning:"Prices are snapshots at capture time; API delay applies and these are not closing prices."});
  }catch(e){return json({error:(e as Error).message},503)}
 }
 if(path==="/api/betfair/markets"&&request.method==="GET"){
  try{const markets=await listMarketCatalogue(env,{eventTypeIds:[],marketStartTime:{from:new Date().toISOString()}});return json({markets,source:"Betfair Exchange API",mode:"read-only delayed key expected"});}catch(e){return json({error:(e as Error).message},503);}
 }
 return json({error:"Not found"},404);
}
export default {
 async fetch(request:Request,env:Env):Promise<Response>{
  const url=new URL(request.url);
  if(url.pathname.startsWith("/api/")){
   try{return await api(request,env)}catch(e){return json({error:"Server error",detail:(e as Error).message},500)}
  }
  return env.ASSETS.fetch(request);
 },
 async scheduled(_event:ScheduledController,env:Env,ctx:ExecutionContext){
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Dublin",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
  const get=(t:string)=>parts.find(p=>p.type===t)?.value||"";
  const hour=get("hour"),minute=get("minute");
  if(minute==="00"&&hour==="02"){
   const slot=`${get("year")}-${get("month")}-${get("day")}-02:00`;
   ctx.waitUntil(runScheduledIngestion(env,slot));
  }

  if(minute==="00"&&(hour==="06"||hour==="14")){
   const now=new Date(),until=new Date(now.getTime()+48*60*60*1000);
   const due=await env.DB.prepare("SELECT DISTINCT f.id FROM fixtures f JOIN betfair_market_links l ON l.fixture_id=f.id WHERE f.sport='FOOTBALL' AND f.start_time>? AND f.start_time<=? AND l.mapping_status='CONFIRMED' ORDER BY f.start_time ASC LIMIT 20").bind(now.toISOString(),until.toISOString()).all();
   for(const row of (due.results||[]) as any[])ctx.waitUntil(captureBetfairFixture(env,String(row.id)).catch(()=>null));
  }
  if(minute==="00"&&(hour==="07"||hour==="15")){const slot=`${get("year")}-${get("month")}-${get("day")}-${hour}:00`;ctx.waitUntil(runScheduledAnalysis(env,slot));}
 }
};
