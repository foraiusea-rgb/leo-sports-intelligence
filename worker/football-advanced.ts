import { poisson } from "./math";
export type TeamSample={xgFor:number|null;xgAgainst:number|null;goalsFor:number;goalsAgainst:number;venue:"HOME"|"AWAY"};
export type AdvancedInput={home:TeamSample[];away:TeamSample[];leagueHomeGoals:number;leagueAwayGoals:number;leagueHomeXg:number;leagueAwayXg:number};
const avg=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
function rates(rows:TeamSample[],venue:"HOME"|"AWAY"){
 const subset=rows.filter(x=>x.venue===venue),use=subset.length>=3?subset:rows;
 return {forXg:avg(use.map(x=>x.xgFor).filter((x):x is number=>x!==null&&Number.isFinite(x))),againstXg:avg(use.map(x=>x.xgAgainst).filter((x):x is number=>x!==null&&Number.isFinite(x))),forGoals:avg(use.map(x=>x.goalsFor)),againstGoals:avg(use.map(x=>x.goalsAgainst)),n:use.length};
}
export function estimateExpectedGoals(input:AdvancedInput){
 const h=rates(input.home,"HOME"),a=rates(input.away,"AWAY");
 if(h.n<3||a.n<3)throw new Error("At least three prior matches per team are required.");
 const homeAttack=h.forXg>0?h.forXg:h.forGoals,awayDefence=a.againstXg>0?a.againstXg:a.againstGoals;
 const awayAttack=a.forXg>0?a.forXg:a.forGoals,homeDefence=h.againstXg>0?h.againstXg:h.againstGoals;
 const leagueHXg=input.leagueHomeXg>0?input.leagueHomeXg:input.leagueHomeGoals;
 const leagueAXg=input.leagueAwayXg>0?input.leagueAwayXg:input.leagueAwayGoals;
 if(!(leagueHXg>0&&leagueAXg>0))throw new Error("Insufficient competition baseline data.");
 const lambdaHome=clamp(leagueHXg*(homeAttack/leagueHXg)*(awayDefence/leagueAXg),.1,5.5);
 const lambdaAway=clamp(leagueAXg*(awayAttack/leagueAXg)*(homeDefence/leagueHXg),.1,5.5);
 return {lambdaHome,lambdaAway,homeMatches:h.n,awayMatches:a.n,method:"Venue-aware xG rates where available, goals fallback where xG is absent; opponent defence adjusted against competition baseline."};
}
export function dixonColesScoreMatrix(lambdaHome:number,lambdaAway:number,rho=-.05,maxGoals=10){
 if(!(lambdaHome>0&&lambdaAway>0)||!Number.isInteger(maxGoals)||maxGoals<6||maxGoals>15)throw new Error("Invalid expected-goals or score-grid input.");
 const matrix:number[][]=[];
 for(let h=0;h<=maxGoals;h++){const row:number[]=[];for(let a=0;a<=maxGoals;a++){
  let tau=1;
  if(h===0&&a===0)tau=1-lambdaHome*lambdaAway*rho;
  else if(h===0&&a===1)tau=1+lambdaHome*rho;
  else if(h===1&&a===0)tau=1+lambdaAway*rho;
  else if(h===1&&a===1)tau=1-rho;
  row.push(Math.max(0,poisson(h,lambdaHome)*poisson(a,lambdaAway)*tau));
 }matrix.push(row);}
 const sum=matrix.flat().reduce((s,p)=>s+p,0);
 return matrix.map(row=>row.map(p=>p/sum));
}
export function deriveAdvancedMarkets(matrix:number[][]){
 let home=0,draw=0,away=0,btts=0;const totals=[0,0,0,0];const scores:Array<{score:string;probability:number}>=[];
 matrix.forEach((row,h)=>row.forEach((p,a)=>{if(h>a)home+=p;else if(h===a)draw+=p;else away+=p;if(h>0&&a>0)btts+=p;const total=h+a;for(const line of [1.5,2.5,3.5])if(total>line)totals[[1.5,2.5,3.5].indexOf(line)]+=p;scores.push({score:`${h}-${a}`,probability:p});}));
 scores.sort((a,b)=>b.probability-a.probability);
 return {markets:[{market:"1X2",outcomes:[{outcome:"HOME",probability:home},{outcome:"DRAW",probability:draw},{outcome:"AWAY",probability:away}]},{market:"OVER_UNDER_1_5",outcomes:[{outcome:"OVER",probability:totals[0]},{outcome:"UNDER",probability:1-totals[0]}]},{market:"OVER_UNDER_2_5",outcomes:[{outcome:"OVER",probability:totals[1]},{outcome:"UNDER",probability:1-totals[1]}]},{market:"OVER_UNDER_3_5",outcomes:[{outcome:"OVER",probability:totals[2]},{outcome:"UNDER",probability:1-totals[2]}]},{market:"BTTS",outcomes:[{outcome:"YES",probability:btts},{outcome:"NO",probability:1-btts}]}],topCorrectScores:scores.slice(0,5)};
}

export function deriveHandicapMarkets(matrix:number[][]){
 if(!matrix.length||matrix.some(row=>row.length!==matrix.length)||matrix.some(row=>row.some(p=>!Number.isFinite(p)||p<0)))throw new Error("A square non-negative score-probability matrix is required.");
 const total=matrix.flat().reduce((s,p)=>s+p,0);
 if(!(total>0))throw new Error("Score-probability matrix must have positive mass.");
 const asian=[-1.5,-0.5,0.5,1.5].map(line=>{
  let home=0,away=0,push=0;
  matrix.forEach((row,h)=>row.forEach((p,a)=>{const d=h+line-a;if(d>1e-12)home+=p;else if(d< -1e-12)away+=p;else push+=p;}));
  return {market:"ASIAN_HANDICAP",line,outcomes:[{outcome:"HOME",probability:home/total},{outcome:"PUSH",probability:push/total},{outcome:"AWAY",probability:away/total}]};
 });
 const european=[-1,0,1].map(line=>{
  let home=0,draw=0,away=0;
  matrix.forEach((row,h)=>row.forEach((p,a)=>{const d=h+line-a;if(d>0)home+=p;else if(d===0)draw+=p;else away+=p;}));
  return {market:"EUROPEAN_HANDICAP",line,outcomes:[{outcome:"HOME",probability:home/total},{outcome:"DRAW",probability:draw/total},{outcome:"AWAY",probability:away/total}]};
 });
 return [...asian,...european];
}
