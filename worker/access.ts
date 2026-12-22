import type { Env } from "./types";
type Jwk = JsonWebKey & { kid?: string; alg?: string };
let cached: { expiresAt: number; keys: Jwk[] } | null = null;
const decode = (part: string) => {
 const normalized=part.replace(/-/g,"+").replace(/_/g,"/");
 const binary=atob(normalized);
 return Uint8Array.from(binary,c=>c.charCodeAt(0));
};
function parsePart(part:string){return JSON.parse(new TextDecoder().decode(decode(part)));}
async function signingKeys(domain:string):Promise<Jwk[]>{
 if(cached&&cached.expiresAt>Date.now())return cached.keys;
 const response=await fetch("https://"+domain+"/cdn-cgi/access/certs",{headers:{accept:"application/json"}});
 if(!response.ok)throw new Error("Unable to retrieve Cloudflare Access signing keys.");
 const data:any=await response.json();
 if(!Array.isArray(data.keys))throw new Error("Invalid Cloudflare Access signing-key response.");
 cached={keys:data.keys,expiresAt:Date.now()+5*60*1000};
 return cached.keys;
}
/** Verifies the Cloudflare Access assertion; never trusts an unsigned identity header. */
export async function verifyAccessAssertion(request:Request,env:Env):Promise<boolean>{
 if(!env.ACCESS_TEAM_DOMAIN||!env.ACCESS_AUD)return false;
 const token=request.headers.get("cf-access-jwt-assertion");
 if(!token)return false;
 try{
  const parts=token.split(".");if(parts.length!==3)return false;
  const header=parsePart(parts[0]),claims=parsePart(parts[1]);
  if(header.alg!=="RS256"||typeof header.kid!=="string")return false;
  const domain=env.ACCESS_TEAM_DOMAIN.replace(/^https:\/\//,"").replace(/\/$/,"").toLowerCase();
  if(claims.iss!=="https://"+domain||!Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUD))return false;
  const now=Math.floor(Date.now()/1000);
  if(!Number.isFinite(claims.exp)||claims.exp<=now||Number(claims.nbf||0)>now+60)return false;
  const jwk=(await signingKeys(domain)).find(k=>k.kid===header.kid&&(!k.alg||k.alg==="RS256"));
  if(!jwk)return false;
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  return await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,decode(parts[2]),new TextEncoder().encode(parts[0]+"."+parts[1]));
 }catch{return false;}
}
