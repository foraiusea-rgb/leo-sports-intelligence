import type { Env } from "./types";

const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const uid=()=>crypto.randomUUID();
const asNum=(v:unknown)=>Number.isFinite(Number(v))?Number(v):0;
const isObj=(v:unknown):v is Record<string,any>=>!!v&&typeof v==="object"&&!Array.isArray(v);

async function authorized(request:Request,env:Env){
 const token=env.INGESTION_TOKEN;
 return !!token&&request.headers.get("authorization")==="Bearer "+token;
}
function parseCricsheet(data:any){
 if(!isObj(data)||!isObj(data.info)||!Array.isArray(data.innings))throw new Error("Invalid Cricsheet JSON: expected info and innings.");
 const teams=data.info.teams;
 if(!Array.isArray(teams)||teams.length!==2||!Array.isArray(data.info.dates)||!data.info.dates[0])throw new Error("Cricsheet match metadata is incomplete.");
 const matchDate=new Date(String(data.info.dates[0])+"T00:00:00Z");
 if(Number.isNaN(matchDate.getTime()))throw new Error("Invalid match date.");
 const innings:any[]=[];
 let totalDeliveries=0;
 for(let i=0;i<data.innings.length;i++){
  const inn=data.innings[i];
  if(!isObj(inn)||typeof inn.team!=="string"||!Array.isArray(inn.overs))throw new Error("Invalid innings structure.");
  let runs=0,wickets=0,legalBalls=0;
  const extras:Record<string,number>={};
  const deliveries:any[]=[];
  for(const over of inn.overs){
   const overNo=asNum(over.over);
   if(!Array.isArray(over.deliveries))throw new Error("Invalid over deliveries.");
   for(let j=0;j<over.deliveries.length;j++){
    const d=over.deliveries[j];
    if(!isObj(d)||typeof d.batter!=="string"||typeof d.bowler!=="string"||typeof d.non_striker!=="string"||!isObj(d.runs))throw new Error("Invalid delivery record.");
    const batterRuns=asNum(d.runs.batter),totalRuns=asNum(d.runs.total),extraObj=isObj(d.extras)?d.extras:{};
    const hasWide=asNum(extraObj.wides)>0,hasNoBall=asNum(extraObj.noballs)>0;
    const legal=!hasWide&&!hasNoBall;
    runs+=totalRuns;if(legal)legalBalls++;
    for(const [k,v] of Object.entries(extraObj))extras[k]=(extras[k]||0)+asNum(v);
    const wicketsArray=Array.isArray(d.wickets)?d.wickets:[];
    wickets+=wicketsArray.filter((w:any)=>!["retired hurt","obstructing the field"].includes(String(w.kind||"").toLowerCase())).length;
    deliveries.push({over:overNo,delivery:j+1,batter:d.batter,bowler:d.bowler,nonStriker:d.non_striker,batterRuns,totalRuns,extras:extraObj,wickets:wicketsArray,legal});
    totalDeliveries++;
   }
  }
  innings.push({number:i+1,team:inn.team,runs,wickets,legalBalls,extras,deliveries,target:inn.target||null});
 }
 return {date:matchDate.toISOString(),teams,innings,meta:data.meta||{},info:data.info,totalDeliveries};
}
export async function handleCricketIngestion(request:Request,env:Env):Promise<Response|null>{
 const path=new URL(request.url).pathname;
 if(path!=="/api/admin/ingest/cricsheet-match"||request.method!=="POST")return null;
 if(!await authorized(request,env))return json({error:"Unauthorized."},401);
 const raw=await request.text();
 if(raw.length>5_000_000)return json({error:"Payload too large; maximum JSON payload is 5 MB per match."},413);
 let parsed:any;
 try{parsed=parseCricsheet(JSON.parse(raw));}catch(e){return json({error:"Invalid Cricsheet match JSON",detail:(e as Error).message},400);}
 if(parsed.totalDeliveries>5000)return json({error:"Match exceeds 5,000-delivery safety limit."},413);
 const info=parsed.info,teams=parsed.teams;
 const format=String(info?.match_type||"UNKNOWN").toUpperCase();
 const competition=String(info?.event?.name||info?.competition?.name||"Cricsheet");
 const suppliedName=request.headers.get("x-cricsheet-filename")||"";
 const filename=suppliedName.split(/[\\/]/).pop()||"";
 const stableName=/^[A-Za-z0-9._-]{1,105}$/i.test(filename)&&filename.toLowerCase().endsWith(".json")?filename:null;
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw));
 const contentHash=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");
 const externalId=stableName?"FILE:"+stableName:"SHA256:"+contentHash;
 const home=teams[0],away=teams[1];
 const fixtureId=uid();
 await env.DB.prepare(`INSERT INTO fixtures(id,sport,competition,season,home_team,away_team,start_time,status,format,data_quality,external_id,source)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(source,external_id) DO UPDATE SET competition=excluded.competition,home_team=excluded.home_team,away_team=excluded.away_team,start_time=excluded.start_time,format=excluded.format`)
 .bind(fixtureId,"CRICKET",competition,String(parsed.date.slice(0,4)),home,away,parsed.date,"COMPLETED",format,"VERIFIED",externalId,"CRICSHEET").run();
 const existing:any=await env.DB.prepare("SELECT id FROM fixtures WHERE source='CRICSHEET' AND external_id=?").bind(externalId).first();
 const actualFixtureId=existing?.id||fixtureId;
 const archiveKey=`cricsheet/matches/${encodeURIComponent(externalId)}.json`;
 await env.DATA_BUCKET.put(archiveKey,raw,{httpMetadata:{contentType:"application/json"}});
 for(const inn of parsed.innings){
  const inningsId=uid();
  await env.DB.prepare(`INSERT INTO cricket_innings(id,fixture_id,innings_number,batting_team,target_runs,total_runs,total_wickets,legal_balls,extras_json)
   VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(fixture_id,innings_number) DO UPDATE SET batting_team=excluded.batting_team,target_runs=excluded.target_runs,total_runs=excluded.total_runs,total_wickets=excluded.total_wickets,legal_balls=excluded.legal_balls,extras_json=excluded.extras_json`)
   .bind(inningsId,actualFixtureId,inn.number,inn.team,inn.target?.overs?asNum(inn.target.runs):null,inn.runs,inn.wickets,inn.legalBalls,JSON.stringify(inn.extras)).run();
  const existingInn:any=await env.DB.prepare("SELECT id FROM cricket_innings WHERE fixture_id=? AND innings_number=?").bind(actualFixtureId,inn.number).first();
  const actualInnId=existingInn?.id||inningsId;
  await env.DB.prepare("DELETE FROM cricket_deliveries WHERE innings_id=?").bind(actualInnId).run();
  for(let offset=0;offset<inn.deliveries.length;offset+=50){
   const batch=inn.deliveries.slice(offset,offset+50);
   const stmts=batch.map((d:any)=>env.DB.prepare(`INSERT INTO cricket_deliveries(id,innings_id,over_number,delivery_number,batter,bowler,non_striker,batter_runs,total_runs,extras_json,wicket_json,legal_ball)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).bind(uid(),actualInnId,d.over,d.delivery,d.batter,d.bowler,d.nonStriker,d.batterRuns,d.totalRuns,JSON.stringify(d.extras),d.wickets.length?JSON.stringify(d.wickets):null,d.legal?1:0));
   await env.DB.batch(stmts);
  }
 }
 const winner=info?.outcome?.winner;
 const scores=parsed.innings.map((x:any)=>({team:x.team,runs:x.runs,wickets:x.wickets,legal_balls:x.legalBalls}));
 const firstTwo=parsed.innings.slice(0,2);
 const homeScore=firstTwo.filter((x:any)=>x.team===home).reduce((sum:number,x:any)=>sum+x.runs,0);
 const awayScore=firstTwo.filter((x:any)=>x.team===away).reduce((sum:number,x:any)=>sum+x.runs,0);
 await env.DB.prepare("INSERT INTO results(fixture_id,home_score,away_score,result_json,verified,source,recorded_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(fixture_id) DO UPDATE SET home_score=excluded.home_score,away_score=excluded.away_score,result_json=excluded.result_json,verified=1,source=excluded.source,recorded_at=excluded.recorded_at")
 .bind(actualFixtureId,homeScore,awayScore,JSON.stringify({winner:winner||null,result:info?.outcome?.result||null,method:info?.outcome?.by||null,scores,archive_key:archiveKey,score_scope:"first two innings only; winner/draw metadata is authoritative for match result"}),1,"CRICSHEET",new Date().toISOString()).run();
 return json({ok:true,fixture_id:actualFixtureId,external_id:externalId,identity:stableName?"source_filename":"content_hash",source:"Cricsheet",format,teams,innings:parsed.innings.length,deliveries:parsed.totalDeliveries,verified_result:!!winner,archive_key:archiveKey,note:"Ball-by-ball data is normalized; this is data ingestion only and does not produce match probabilities."});
}
