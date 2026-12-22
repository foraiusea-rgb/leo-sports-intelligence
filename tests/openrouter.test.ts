import {afterEach,describe,expect,it,vi} from "vitest";
import {explainWithOpenRouter} from "../worker/openrouter";
const env:any={OPENROUTER_API_KEY:"test-key"};
afterEach(()=>vi.unstubAllGlobals());
describe("OpenRouter explanation-only integration",()=>{
 it("uses automatic model selection by default and stores explanation provenance",async()=>{
  const fetchMock=vi.fn(async(_url:string,init:any)=>{const body=JSON.parse(init.body);expect(body.model).toBe("openrouter/auto");expect(body.temperature).toBe(.1);expect(body.messages[0].content).toContain("NEVER calculate");return new Response(JSON.stringify({model:"provider/model",choices:[{message:{content:"The sample is small; interpret cautiously."}}]}),{status:200,headers:{"content-type":"application/json"}});});
  vi.stubGlobal("fetch",fetchMock);
  const out=await explainWithOpenRouter(env,{subject_type:"metrics",facts:{fixtures:12,brier:.21}});
  expect(out.provider).toBe("OpenRouter");expect(out.model).toBe("provider/model");expect(out.explanation).toContain("sample is small");expect(out.inputHash).toMatch(/^[a-f0-9]{64}$/);expect(out.promptVersion).toBe("leo-explain-only-v1");
 });
 it("honours an explicit configured model",async()=>{
  const fetchMock=vi.fn(async(_url:string,init:any)=>{expect(JSON.parse(init.body).model).toBe("openai/gpt-4o-mini");return new Response(JSON.stringify({model:"openai/gpt-4o-mini",choices:[{message:{content:"Explanation."}}]}),{status:200});});
  vi.stubGlobal("fetch",fetchMock);
  await explainWithOpenRouter({...env,OPENROUTER_MODEL:"openai/gpt-4o-mini"},{subject_type:"fixture",facts:{status:"scheduled"}});
 });
 it("rejects missing credentials and oversized facts",async()=>{
  await expect(explainWithOpenRouter({}, {subject_type:"metrics",facts:{}})).rejects.toThrow(/not configured/);
  await expect(explainWithOpenRouter(env,{subject_type:"metrics",facts:{payload:"x".repeat(25000)}})).rejects.toThrow(/24 KB/);
 });
 it("surfaces provider and empty-response errors",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>new Response("failure",{status:429})));
  await expect(explainWithOpenRouter(env,{subject_type:"fixture",facts:{}})).rejects.toThrow(/HTTP 429/);
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({choices:[]}),{status:200})));
  await expect(explainWithOpenRouter(env,{subject_type:"fixture",facts:{}})).rejects.toThrow(/no explanation/);
 });
});
