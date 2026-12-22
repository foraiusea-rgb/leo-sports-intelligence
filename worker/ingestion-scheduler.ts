import type { Env } from "./types";
import { handleIngestion } from "./ingestion";

type Target = { id:string; source:string; competition_id:string; season_id:string; page_size:number; next_offset:number };
const uid=()=>crypto.randomUUID();
const asJson=async(response:Response)=>{try{return await response.json() as any}catch{return {error:"Source importer returned invalid JSON."}}};

async function updateHealth(env:Env,source:string,ok:boolean,error?:string){
 const now=new Date().toISOString();
 if(ok){
  await env.DB.prepare("INSERT INTO source_health(source,last_success_at,last_error,consecutive_failures,updated_at) VALUES(?,?,NULL,0,?) ON CONFLICT(source) DO UPDATE SET last_success_at=excluded.last_success_at,last_error=NULL,consecutive_failures=0,updated_at=excluded.updated_at")
   .bind(source,now,now).run();
 }else{
  await env.DB.prepare("INSERT INTO source_health(source,last_failure_at,last_error,consecutive_failures,updated_at) VALUES(?,?,?,1,?) ON CONFLICT(source) DO UPDATE SET last_failure_at=excluded.last_failure_at,last_error=excluded.last_error,consecutive_failures=source_health.consecutive_failures+1,updated_at=excluded.updated_at")
   .bind(source,now,(error||"Unknown source failure").slice(0,1000),now).run();
 }
}

/** Runs at most one configured StatsBomb competition-season page per daily slot.
 * Each page is capped at ten matches; no global scrape or unbounded fan-out. */
export async function runScheduledIngestion(env:Env,slot:string,now=new Date()){
 if(!env.INGESTION_TOKEN)return {skipped:true,reason:"INGESTION_TOKEN is not configured."};
 const existing=await env.DB.prepare("SELECT id FROM data_imports WHERE source='SYSTEM' AND import_type='SCHEDULED_INGESTION' AND details_json LIKE ? LIMIT 1").bind("%"+slot+"%").first();
 if(existing)return {skipped:true,reason:"Scheduled ingestion slot already recorded."};
 const targetResult=await env.DB.prepare("SELECT id,source,competition_id,season_id,page_size,next_offset FROM ingestion_targets WHERE active=1 ORDER BY COALESCE(last_run_at,'1970-01-01') ASC,created_at ASC LIMIT 1").first();
 if(!targetResult)return {skipped:true,reason:"No active StatsBomb ingestion targets configured."};
 const target=targetResult as unknown as Target;
 const pageSize=Math.min(10,Math.max(1,Number(target.page_size)||5));
 const request=new Request("https://internal.local/api/admin/ingest/statsbomb",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+env.INGESTION_TOKEN},body:JSON.stringify({competition_id:Number(target.competition_id),season_id:Number(target.season_id),limit:pageSize,offset:Number(target.next_offset)||0})});
 let response:Response|null=null;
 try{
  response=await handleIngestion(request,env);
  if(!response)throw new Error("StatsBomb importer route was unavailable.");
  const result=await asJson(response);
  if(!response.ok||result.error)throw new Error(String(result.detail||result.error||"StatsBomb import failed"));
  const available=Math.max(0,Number(result.available_matches)||0);
  const oldOffset=Number(target.next_offset)||0;
  const nextOffset=available>0&&oldOffset+pageSize>=available?0:oldOffset+pageSize;
  const finished=now.toISOString();
  await env.DB.prepare("UPDATE ingestion_targets SET next_offset=?,last_run_at=?,last_status='COMPLETED',last_error=NULL,updated_at=? WHERE id=?")
   .bind(nextOffset,finished,finished,target.id).run();
  await updateHealth(env,"STATSBOMB_OPEN_DATA",true);
  const logId=uid();
  await env.DB.prepare("INSERT INTO data_imports(id,source,import_type,status,competition_id,season_id,records_seen,records_imported,records_skipped,started_at,completed_at,details_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(logId,"SYSTEM","SCHEDULED_INGESTION","COMPLETED",target.competition_id,target.season_id,Number(result.seen)||0,Number(result.imported)||0,Number(result.skipped)||0,finished,finished,JSON.stringify({slot,target_id:target.id,offset:oldOffset,next_offset:nextOffset,page_size:pageSize,import_id:result.import_id||null})).run();
  return {ok:true,source:"STATSBOMB_OPEN_DATA",competition_id:target.competition_id,season_id:target.season_id,offset:oldOffset,next_offset:nextOffset,seen:result.seen,imported:result.imported,skipped:result.skipped};
 }catch(e){
  const message=(e as Error).message;
  const finished=now.toISOString();
  await env.DB.prepare("UPDATE ingestion_targets SET last_run_at=?,last_status='FAILED',last_error=?,updated_at=? WHERE id=?").bind(finished,message.slice(0,1000),finished,target.id).run();
  await updateHealth(env,"STATSBOMB_OPEN_DATA",false,message);
  const logId=uid();
  await env.DB.prepare("INSERT INTO data_imports(id,source,import_type,status,competition_id,season_id,error,started_at,completed_at,details_json) VALUES(?,?,?,?,?,?,?,?,?,?)")
   .bind(logId,"SYSTEM","SCHEDULED_INGESTION","FAILED",target.competition_id,target.season_id,message.slice(0,1000),finished,finished,JSON.stringify({slot,target_id:target.id,offset:target.next_offset})).run();
  return {ok:false,source:"STATSBOMB_OPEN_DATA",error:message};
 }
}
