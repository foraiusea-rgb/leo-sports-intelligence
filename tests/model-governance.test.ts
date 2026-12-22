import {describe,expect,it} from "vitest";
import {isPromotionEligible} from "../worker/learning";
const candidate={model_version:"candidate-v2",sport:"CRICKET",market_family:"CRICKET_MATCH_WIN",status:"CANDIDATE"};
const evidence={candidate_version:"candidate-v2",baseline_version:"baseline-v1",sport:"CRICKET",market:"CRICKET_MATCH_WIN",sample_size:120,candidate_wins:1};
describe("controlled model approval",()=>{
 it("allows a candidate only with matching dual-metric validation evidence and 100+ paired fixtures",()=>{
  expect(isPromotionEligible(candidate,evidence,"candidate-v2","baseline-v1","CRICKET","CRICKET_MATCH_WIN")).toBe(true);
 });
 it("rejects a failed validation",()=>expect(isPromotionEligible(candidate,{...evidence,candidate_wins:0},"candidate-v2","baseline-v1","CRICKET","CRICKET_MATCH_WIN")).toBe(false));
 it("rejects fewer than 100 paired fixtures",()=>expect(isPromotionEligible(candidate,{...evidence,sample_size:99},"candidate-v2","baseline-v1","CRICKET","CRICKET_MATCH_WIN")).toBe(false));
 it("rejects mismatched candidate or baseline",()=>expect(isPromotionEligible(candidate,evidence,"candidate-v2","other-baseline","CRICKET","CRICKET_MATCH_WIN")).toBe(false));
 it("rejects mismatched sport or market",()=>expect(isPromotionEligible(candidate,evidence,"candidate-v2","baseline-v1","FOOTBALL","1X2")).toBe(false));
 it("rejects a model that is not still a candidate",()=>expect(isPromotionEligible({...candidate,status:"RETIRED"},evidence,"candidate-v2","baseline-v1","CRICKET","CRICKET_MATCH_WIN")).toBe(false));
});
