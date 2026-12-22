import {describe,expect,it} from "vitest";
import {simulateAdvancedCricket} from "../worker/cricket-advanced";
const rows=(base:number)=>Array.from({length:25},(_,i)=>({runs:base+i,wickets:i%10,legalBalls:120}));
describe("format-aware cricket innings bootstrap",()=>{
 it("is deterministic and normalized for T20",()=>{const input={format:"T20" as const,homeInnings:rows(180),awayInnings:rows(130),simulations:5000,seed:9};const a=simulateAdvancedCricket(input),b=simulateAdvancedCricket(input);expect(a.probabilities).toEqual(b.probabilities);expect(a.probabilities.reduce((s,x)=>s+x.probability,0)).toBeCloseTo(1,12);expect(a.probabilities[0].probability).toBeGreaterThan(a.probabilities[2].probability);});
 it("supports ODI legal-ball bounds",()=>{expect(()=>simulateAdvancedCricket({format:"ODI",homeInnings:rows(200).map(x=>({...x,legalBalls:301})),awayInnings:rows(200)})).toThrow(/invalid totals/);});
 it("requires enough format-specific history",()=>{expect(()=>simulateAdvancedCricket({format:"T20",homeInnings:rows(100).slice(0,5),awayInnings:rows(100)})).toThrow(/at least 20/);});
 it("withholds Test cricket until a draw-aware model exists",()=>{expect(()=>simulateAdvancedCricket({format:"TEST" as any,homeInnings:rows(100),awayInnings:rows(100)})).toThrow(/Test matches require/);});
 it("rejects invalid simulation counts",()=>{expect(()=>simulateAdvancedCricket({format:"T20",homeInnings:rows(100),awayInnings:rows(100),simulations:99})).toThrow(/1,000 and 100,000/);});
});
