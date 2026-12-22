import type { Env } from "./types";
import { listMarketBook } from "./betfair";

type Link={id:string;fixture_id:string;event_id:string;market_id:string;market_type:string;selection_map_json:string};
const uid=()=>crypto.randomUUID();
export const outcomeForTest=(mappingJson:string,selectionId:string):string|null=>{try{return (JSON.parse(mappingJson) as Record<string,string>)[selectionId]||null}catch{return null}};
const outcomeFor=(link:Link,selectionId:string)=>outcomeForTest(link.selection_map_json,selectionId);
export async function captureBetfairFixture(env:Env,fixtureId:string,now=new Date()){
 const rows=await env.DB.prepare("SELECT * FROM betfair_market_links WHERE fixture_id=? AND mapping_status='CONFIRMED' ORDER BY market_type").bind(fixtureId).all();
 const links=(rows.results||[]) as unknown as Link[];
 if(!links.length)return {fixture_id:fixtureId,captured:0,reason:"No confirmed Betfair market mappings."};
 let captured=0;const batches:Link[][]=[];for(let i=0;i<links.length;i+=40)batches.push(links.slice(i,i+40));
 for(const batch of batches){
  const books=await listMarketBook(env,batch.map(x=>x.market_id));
  const byId=new Map(books.map((x:any)=>[String(x.marketId),x]));
  for(const link of batch){
   const book:any=byId.get(link.market_id);if(!book)continue;
   if(!["OPEN","SUSPENDED","CLOSED"].includes(String(book.status||"")))continue;
   for(const runner of book.runners||[]){
    const outcome=outcomeFor(link,String(runner.selectionId));if(!outcome)continue;
    const price=runner.ex?.availableToBack?.[0]?.price;
    if(!Number.isFinite(Number(price))||Number(price)<=1)continue;
    await env.DB.prepare("INSERT INTO market_prices(id,fixture_id,market,outcome,decimal_odds,source,captured_at,market_id,selection_id,market_status,total_matched) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
     .bind(uid(),fixtureId,link.market_type==="MATCH_ODDS"?"1X2":link.market_type==="OVER_UNDER_25"?"OVER_2_5":"BTTS",outcome,Number(price),"BETFAIR",now.toISOString(),link.market_id,String(runner.selectionId),String(book.status),Number(book.totalMatched)||null).run();
    captured++;
   }
  }
 }
 return {fixture_id:fixtureId,markets:links.length,captured,captured_at:now.toISOString(),source:"BETFAIR",mode:"read-only"};
}
