import {afterEach,describe,expect,it,vi} from "vitest";
import {verifyAccessAssertion} from "../worker/access";
afterEach(()=>vi.unstubAllGlobals());
const enc=(value:unknown)=>btoa(unescape(encodeURIComponent(JSON.stringify(value)))).replaceAll("=","").split("+").join("-").split("/").join("_");
describe("Cloudflare Access JWT verification",()=>{
 it("denies requests when Access is not configured or assertion is absent",async()=>{
  const request=new Request("https://example.test/api/fixtures");
  expect(await verifyAccessAssertion(request,{} as any)).toBe(false);
  expect(await verifyAccessAssertion(request,{ACCESS_TEAM_DOMAIN:"team.cloudflareaccess.com",ACCESS_AUD:"aud"} as any)).toBe(false);
 });
 it("validates signature, issuer, audience and expiry",async()=>{
  const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
  const jwk=await crypto.subtle.exportKey("jwk",pair.publicKey);(jwk as any).kid="test-kid";
  const domain="team.cloudflareaccess.com",aud="app-audience",now=Math.floor(Date.now()/1000);
  const h=enc({alg:"RS256",typ:"JWT",kid:"test-kid"}),p=enc({iss:"https://"+domain,aud:[aud],exp:now+300,nbf:now-5});
  const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,new TextEncoder().encode(h+"."+p));
  const sig=btoa(String.fromCharCode(...new Uint8Array(signature))).replaceAll("=","").split("+").join("-").split("/").join("_");
  const token=h+"."+p+"."+sig;
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({keys:[jwk]}),{status:200})));
  const env:any={ACCESS_TEAM_DOMAIN:domain,ACCESS_AUD:aud};
  expect(await verifyAccessAssertion(new Request("https://example.test",{headers:{"cf-access-jwt-assertion":token}}),env)).toBe(true);
  const badAud=enc({iss:"https://"+domain,aud:["wrong"],exp:now+300});
  expect(await verifyAccessAssertion(new Request("https://example.test",{headers:{"cf-access-jwt-assertion":h+"."+badAud+"."+sig}}),env)).toBe(false);
  const expired=enc({iss:"https://"+domain,aud:[aud],exp:now-1});
  expect(await verifyAccessAssertion(new Request("https://example.test",{headers:{"cf-access-jwt-assertion":h+"."+expired+"."+sig}}),env)).toBe(false);
 });
});
