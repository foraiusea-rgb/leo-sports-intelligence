import type { Env } from "./types";

// Read-only market data. Intentionally no placeOrders/cancelOrders/updateOrders methods.
export async function listMarketCatalogue(env:Env, filter:Record<string,unknown>) {
  if(!env.BETFAIR_APP_KEY || !env.BETFAIR_SESSION_TOKEN) throw new Error("Betfair credentials are not configured.");
  const response=await fetch("https://api.betfair.com/exchange/betting/json-rpc/v1",{
    method:"POST",
    headers:{
      "X-Application":env.BETFAIR_APP_KEY,
      "X-Authentication":env.BETFAIR_SESSION_TOKEN,
      "Content-Type":"application/json",
      "Accept":"application/json"
    },
    body:JSON.stringify([{jsonrpc:"2.0",method:"SportsAPING/v1.0/listMarketCatalogue",params:{filter,marketProjection:["EVENT","COMPETITION","MARKET_DESCRIPTION","RUNNER_DESCRIPTION"],maxResults:"100"},id:1}])
  });
  if(!response.ok) throw new Error(`Betfair API returned HTTP ${response.status}`);
  const payload:any=await response.json();
  if(payload[0]?.error) throw new Error(payload[0].error.message||"Betfair API error");
  return payload[0]?.result||[];
}
export async function listMarketBook(env:Env, marketIds:string[]) {
  if(!env.BETFAIR_APP_KEY || !env.BETFAIR_SESSION_TOKEN) throw new Error("Betfair credentials are not configured.");
  if(!marketIds.length) return [];
  const response=await fetch("https://api.betfair.com/exchange/betting/json-rpc/v1",{
    method:"POST",
    headers:{"X-Application":env.BETFAIR_APP_KEY,"X-Authentication":env.BETFAIR_SESSION_TOKEN,"Content-Type":"application/json"},
    body:JSON.stringify([{jsonrpc:"2.0",method:"SportsAPING/v1.0/listMarketBook",params:{marketIds,priceProjection:{priceData:["EX_BEST_OFFERS"]}},id:1}])
  });
  if(!response.ok) throw new Error(`Betfair API returned HTTP ${response.status}`);
  const payload:any=await response.json(); if(payload[0]?.error) throw new Error(payload[0].error.message||"Betfair API error");
  return payload[0]?.result||[];
}
