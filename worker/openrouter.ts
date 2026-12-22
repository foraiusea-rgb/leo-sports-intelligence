import type { Env } from "./types";
type ExplainInput = { subject_type: "fixture" | "prediction_run" | "metrics"; subject_id?: string; facts: Record<string, unknown> };
const sha256 = async (value: string) => { const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)); return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join(""); };
/** Narrative layer only: deterministic engine owns every numeric output. */
export async function explainWithOpenRouter(env: Env, input: ExplainInput) {
 if (!env.OPENROUTER_API_KEY) throw new Error("OPENROUTER_API_KEY is not configured.");
 const model = env.OPENROUTER_MODEL || "openrouter/auto"; const factsJson = JSON.stringify(input.facts);
 if (factsJson.length > 24000) throw new Error("Explanation input exceeds the 24 KB limit.");
 const response = await fetch("https://openrouter.ai/api/v1/chat/completions", { method:"POST", headers:{Authorization:"Bearer "+env.OPENROUTER_API_KEY,"Content-Type":"application/json","HTTP-Referer":"https://leo-sports-intelligence.foraiusea.workers.dev","X-Title":"Leo Sports Intelligence"}, body:JSON.stringify({model,temperature:0.1,messages:[{role:"system",content:"You are the explanation layer of a sports statistics research application. Explain only supplied facts, flag missing or contradictory evidence, and state uncertainty. NEVER calculate, estimate, alter, recommend or invent probabilities, odds, expected goals/runs, edges, rankings or predictions. If asked for calculations, say the deterministic engine owns them. Research-only, not betting advice."},{role:"user",content:"Explain this "+input.subject_type+" using only these supplied facts. Separate observed facts from caveats.\n"+factsJson}]}) });
 if (!response.ok) throw new Error("OpenRouter returned HTTP "+response.status+"."); const payload:any=await response.json(); const explanation=payload?.choices?.[0]?.message?.content;
 if (typeof explanation!=="string"||!explanation.trim()) throw new Error("OpenRouter returned no explanation text.");
 return {provider:"OpenRouter",model:payload.model||model,explanation:explanation.trim(),inputHash:await sha256(factsJson),promptVersion:"leo-explain-only-v1"};
}
