import type { Env } from "./types";

const STATS_BOMB_ROOT = "https://raw.githubusercontent.com/hudl/open-data/master/data";
const CRICSHEET_ARCHIVES: Record<string,string> = {
  all: "https://cricsheet.org/downloads/all_json.zip",
  tests: "https://cricsheet.org/downloads/tests_json.zip",
  odis: "https://cricsheet.org/downloads/odis_json.zip",
  t20s: "https://cricsheet.org/downloads/t20s_json.zip"
};
const json = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const uid = () => crypto.randomUUID();

async function authorized(request:Request,env:Env) {
  const token=env.INGESTION_TOKEN;
  if(!token) return false;
  return request.headers.get("authorization")==="Bearer "+token;
}
async function recordImport(env:Env, row:{id:string;source:string;type:string;status:string;started:string;competition?:string;season?:string;details?:unknown}) {
  await env.DB.prepare("INSERT INTO data_imports(id,source,import_type,status,competition_id,season_id,started_at,details_json) VALUES(?,?,?,?,?,?,?,?)")
    .bind(row.id,row.source,row.type,row.status,row.competition||null,row.season||null,row.started,JSON.stringify(row.details||{})).run();
}
async function finishImport(env:Env,id:string,status:string,seen:number,imported:number,skipped:number,error?:string,details?:unknown) {
  await env.DB.prepare("UPDATE data_imports SET status=?,records_seen=?,records_imported=?,records_skipped=?,error=?,completed_at=?,details_json=COALESCE(?,details_json) WHERE id=?")
    .bind(status,seen,imported,skipped,error||null,new Date().toISOString(),details?JSON.stringify(details):null,id).run();
}
function parseKickoff(match:any):string|null {
  const date=match.match_date;
  if(!date)return null;
  const time=match.kick_off || "00:00:00";
  const tz=match.match_date && match.kick_off ? "Z" : "Z";
  const value=new Date(`${date}T${String(time).slice(0,8)}${tz}`);
  return Number.isNaN(value.getTime())?null:value.toISOString();
}
function sumShotStats(events:any[]) {
  const totals=new Map<string,{xg:number;shots:number;onTarget:number;corners:number;yellowCards:number;redCards:number}>();
  for(const event of events) {
    const team=event?.team?.name;if(!team)continue;
    const s=totals.get(team)||{xg:0,shots:0,onTarget:0,corners:0,yellowCards:0,redCards:0};
    const type=event?.type?.name;
    if(type==="Shot"){s.shots++;const xg=Number(event?.shot?.statsbomb_xg);if(Number.isFinite(xg))s.xg+=xg;const outcome=event?.shot?.outcome?.name;if(["Goal","Saved","Saved to Post"].includes(outcome))s.onTarget++;}
    if(type==="Pass"&&event?.pass?.type?.name==="Corner")s.corners++;
    const card=String(event?.foul_committed?.card?.name||event?.bad_behaviour?.card?.name||"").toLowerCase();
    if(card.includes("yellow"))s.yellowCards++;if(card.includes("red"))s.redCards++;
    totals.set(team,s);
  }
  return [...totals.entries()].map(([team,v])=>({team,...v}));
}
async function importStatsBomb(request:Request,env:Env):Promise<Response> {
  if(!await authorized(request,env))return json({error:"Unauthorized. Configure the INGESTION_TOKEN Worker secret and send it as a Bearer token."},401);
  const body:any=await request.json().catch(()=>({}));
  const competitionId=Number(body.competition_id),seasonId=Number(body.season_id);
  const limit=Math.min(25,Math.max(1,Number(body.limit)||10));
  const offset=Math.max(0,Math.floor(Number(body.offset)||0));
  if(!Number.isInteger(competitionId)||!Number.isInteger(seasonId))return json({error:"competition_id and season_id are required numeric StatsBomb IDs."},400);
  const importId=uid(),started=new Date().toISOString();
  await recordImport(env,{id:importId,source:"STATSBOMB_OPEN_DATA",type:"MATCHES_AND_XG",status:"RUNNING",started,competition:String(competitionId),season:String(seasonId),details:{limit,offset}});
  let seen=0,imported=0,skipped=0;
  try {
    const matchesUrl=`${STATS_BOMB_ROOT}/matches/${competitionId}/${seasonId}.json`;
    const matchesResponse=await fetch(matchesUrl,{headers:{"user-agent":"Leo-Sports-Intelligence/phase-2"}});
    if(!matchesResponse.ok)throw new Error(`StatsBomb matches request failed: HTTP ${matchesResponse.status}`);
    const matches:any=await matchesResponse.json();
    if(!Array.isArray(matches))throw new Error("StatsBomb matches response was not an array.");
    const selected=matches.slice(offset,offset+limit);
    for(const match of selected) {
      seen++;
      const externalId=String(match.match_id);
      const home=match.home_team?.home_team_name||match.home_team?.name;
      const away=match.away_team?.away_team_name||match.away_team?.name;
      const kickoff=parseKickoff(match);
      if(!home||!away||!kickoff){skipped++;continue;}
      const fixtureId=uid();
      await env.DB.prepare(`INSERT INTO fixtures(id,sport,competition,season,home_team,away_team,start_time,status,format,data_quality,external_id,source)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(source,external_id) DO UPDATE SET competition=excluded.competition,season=excluded.season,home_team=excluded.home_team,away_team=excluded.away_team,start_time=excluded.start_time`)
        .bind(fixtureId,"FOOTBALL",match.competition?.competition_name||`StatsBomb competition ${competitionId}`,match.season?.season_name||String(seasonId),home,away,kickoff,"COMPLETED","FOOTBALL","VERIFIED",externalId,"STATSBOMB_OPEN_DATA").run();
      const existing:any=await env.DB.prepare("SELECT id FROM fixtures WHERE source=? AND external_id=?").bind("STATSBOMB_OPEN_DATA",externalId).first();
      const actualFixtureId=existing?.id||fixtureId;
      const homeScore=Number(match.home_score),awayScore=Number(match.away_score);
      if(Number.isFinite(homeScore)&&Number.isFinite(awayScore)){
        await env.DB.prepare("INSERT INTO results(fixture_id,home_score,away_score,result_json,verified,source,recorded_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(fixture_id) DO UPDATE SET home_score=excluded.home_score,away_score=excluded.away_score,result_json=excluded.result_json,verified=1,source=excluded.source,recorded_at=excluded.recorded_at")
          .bind(actualFixtureId,homeScore,awayScore,JSON.stringify({home_score:homeScore,away_score:awayScore,statsbomb_match_id:externalId}),1,"STATSBOMB_OPEN_DATA",new Date().toISOString()).run();
      }
      const eventsUrl=`${STATS_BOMB_ROOT}/events/${externalId}.json`;
      const eventsResponse=await fetch(eventsUrl,{headers:{"user-agent":"Leo-Sports-Intelligence/phase-2"}});
      if(!eventsResponse.ok){skipped++;continue;}
      const events:any=await eventsResponse.json();
      if(!Array.isArray(events)){skipped++;continue;}
      const key=`statsbomb/events/${externalId}.json`;
      await env.DATA_BUCKET.put(key,JSON.stringify(events),{httpMetadata:{contentType:"application/json"}});
      const stats=sumShotStats(events);
      for(const s of stats) {
        await env.DB.prepare(`INSERT INTO team_match_stats(id,fixture_id,team_name,source,metric_set,xg_for,shots,shots_on_target,corners_for,yellow_cards,red_cards,raw_object_key,captured_at)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(fixture_id,team_name,source,metric_set) DO UPDATE SET xg_for=excluded.xg_for,shots=excluded.shots,shots_on_target=excluded.shots_on_target,corners_for=excluded.corners_for,yellow_cards=excluded.yellow_cards,red_cards=excluded.red_cards,raw_object_key=excluded.raw_object_key,captured_at=excluded.captured_at`)
          .bind(uid(),actualFixtureId,s.team,"STATSBOMB_OPEN_DATA","EVENT_STATS_V2",s.xg,s.shots,s.onTarget,s.corners,s.yellowCards,s.redCards,key,new Date().toISOString()).run();
      }
      imported++;
    }
    await finishImport(env,importId,"COMPLETED",seen,imported,skipped,undefined,{requested:limit,offset,available:matches.length,sourceUrl:matchesUrl});
    return json({ok:true,import_id:importId,source:"StatsBomb Open Data",competition_id:competitionId,season_id:seasonId,seen,imported,skipped,available_matches:matches.length,limit,notes:["Imports match metadata, available final scores and event-derived team xG/shots for this bounded batch.","Raw event JSON is archived in R2.","Use offset to page through the competition/season match list. Repeated pages are safe because source IDs are unique."]});
  } catch(e) {
    await finishImport(env,importId,"FAILED",seen,imported,skipped,(e as Error).message);
    return json({error:"StatsBomb import failed",detail:(e as Error).message,import_id:importId,seen,imported,skipped},502);
  }
}
async function archiveCricsheet(request:Request,env:Env):Promise<Response> {
  if(!await authorized(request,env))return json({error:"Unauthorized. Configure the INGESTION_TOKEN Worker secret and send it as a Bearer token."},401);
  const body:any=await request.json().catch(()=>({}));
  const format=String(body.format||"all").toLowerCase();
  const url=CRICSHEET_ARCHIVES[format];
  if(!url)return json({error:"format must be one of all, tests, odis, t20s."},400);
  const importId=uid(),started=new Date().toISOString(),key=`cricsheet/archives/${format}-${new Date().toISOString().slice(0,10)}.zip`;
  await recordImport(env,{id:importId,source:"CRICSHEET",type:"ARCHIVE_DOWNLOAD",status:"RUNNING",started,details:{format,url,key}});
  try {
    const response=await fetch(url,{headers:{"user-agent":"Leo-Sports-Intelligence/phase-2"}});
    if(!response.ok||!response.body)throw new Error(`Cricsheet download failed: HTTP ${response.status}`);
    const length=Number(response.headers.get("content-length")||0);
    if(length>180*1024*1024)throw new Error("Archive exceeds the 180 MB safety limit.");
    await env.DATA_BUCKET.put(key,response.body,{httpMetadata:{contentType:"application/zip"}});
    await env.DB.prepare("UPDATE data_imports SET status='ARCHIVED',archive_key=?,completed_at=?,details_json=? WHERE id=?")
      .bind(key,new Date().toISOString(),JSON.stringify({format,url,contentLength:length||null,parsed:false,reason:"ZIP archived intact; delivery-level parsing is the next cricket pipeline step."}),importId).run();
    return json({ok:true,import_id:importId,source:"Cricsheet",format,archive_key:key,parsed:false,notes:["Original JSON ZIP archived in R2 without modifying its contents.","This phase does not yet extract individual innings/deliveries or create cricket fixtures."]});
  } catch(e) {
    await finishImport(env,importId,"FAILED",0,0,0,(e as Error).message);
    return json({error:"Cricsheet archive failed",detail:(e as Error).message,import_id:importId},502);
  }
}
export async function handleIngestion(request:Request,env:Env):Promise<Response|null> {
  const path=new URL(request.url).pathname;
  if(path==="/api/admin/ingest/discover"&&request.method==="GET"){
    if(!await authorized(request,env))return json({error:"Unauthorized."},401);
    const response=await fetch(`${STATS_BOMB_ROOT}/competitions.json`,{headers:{"user-agent":"Leo-Sports-Intelligence/phase-11"}});
    if(!response.ok)return json({error:"StatsBomb competition discovery failed",status:response.status},502);
    const rows:any=await response.json();if(!Array.isArray(rows))return json({error:"Unexpected competition catalogue format."},502);
    return json({source:"StatsBomb Open Data",competitions:rows.map((x:any)=>({competition_id:x.competition_id,competition_name:x.competition_name,country_name:x.country_name,season_id:x.season_id,season_name:x.season_name,competition_gender:x.competition_gender,competition_youth:x.competition_youth})),count:rows.length,coverage:"Only competitions/seasons published in StatsBomb Open Data; this is not all global football."});
  }
  if(path==="/api/admin/ingest/statsbomb"&&request.method==="POST")return importStatsBomb(request,env);
  if(path==="/api/admin/ingest/cricsheet"&&request.method==="POST")return archiveCricsheet(request,env);
  if(path==="/api/admin/imports"&&request.method==="GET") {
    if(!await authorized(request,env))return json({error:"Unauthorized."},401);
    const rows=await env.DB.prepare("SELECT * FROM data_imports ORDER BY started_at DESC LIMIT 100").all();
    return json({imports:rows.results});
  }
  return null;
}
