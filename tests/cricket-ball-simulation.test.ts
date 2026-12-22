import {describe,expect,it} from "vitest";
import {simulateCricketBallByBall,type BallObservation} from "../worker/cricket-ball-simulation";
function balls(runs:number,overs:number):BallObservation[]{return Array.from({length:overs*6},(_,i)=>({runs,legal:true,wicket:false,over:Math.floor(i/6)}));}
describe("empirical cricket ball-by-ball simulation",()=>{
 it("uses ball-level samples and simulates a target chase",()=>{
  const result=simulateCricketBallByBall({format:"T20",homeBalls:balls(5,20),awayBalls:balls(4,20),simulations:1000,minimumBalls:100,seed:42});
  expect(result.probabilities.find(x=>x.outcome==="HOME")?.probability).toBe(1);
  expect(result.probabilities.reduce((s,x)=>s+x.probability,0)).toBe(1);
  expect(result.modelVersion).toContain("ball-by-ball");
 });
 it("is deterministic for a fixed seed",()=>{
  const input={format:"T20" as const,homeBalls:balls(2,20),awayBalls:balls(3,20),simulations:1000,minimumBalls:100,seed:123};
  expect(simulateCricketBallByBall(input).probabilities).toEqual(simulateCricketBallByBall(input).probabilities);
 });
 it("rejects insufficient delivery history",()=>{
  expect(()=>simulateCricketBallByBall({format:"T20",homeBalls:balls(1,5),awayBalls:balls(1,20),simulations:1000,minimumBalls:100})).toThrow(/historical deliveries/);
 });
 it("rejects Test format until multi-innings modelling exists",()=>{
  expect(()=>simulateCricketBallByBall({format:"TEST" as any,homeBalls:balls(1,20),awayBalls:balls(1,20)})).toThrow(/T20 and ODI only/);
 });
 it("accounts for wickets and stops innings at ten wickets",()=>{
  const wicketBalls=balls(0,20).map(x=>({...x,wicket:true}));
  const result=simulateCricketBallByBall({format:"T20",homeBalls:wicketBalls,awayBalls:balls(1,20),simulations:1000,minimumBalls:100,seed:9});
  expect(result.probabilities.find(x=>x.outcome==="AWAY")?.probability).toBe(1);
 });
});
