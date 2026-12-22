export function poisson(k:number, lambda:number):number {
  if (k < 0 || !Number.isInteger(k) || lambda < 0) return 0;
  let fact=1; for(let i=2;i<=k;i++) fact*=i;
  return Math.exp(-lambda)*Math.pow(lambda,k)/fact;
}
export function footballProbabilities(lambdaHome:number,lambdaAway:number) {
  if(!Number.isFinite(lambdaHome)||!Number.isFinite(lambdaAway)||lambdaHome<=0||lambdaAway<=0||lambdaHome>6||lambdaAway>6) throw new Error("Expected goals must be between 0 and 6.");
  let home=0,draw=0,away=0,over25=0,btts=0;
  const max=12;
  for(let h=0;h<=max;h++) for(let a=0;a<=max;a++){
    const p=poisson(h,lambdaHome)*poisson(a,lambdaAway);
    if(h>a)home+=p;else if(h===a)draw+=p;else away+=p;
    if(h+a>2)over25+=p;if(h>0&&a>0)btts+=p;
  }
  return [
    {market:"1X2",outcome:"HOME",probability:home},
    {market:"1X2",outcome:"DRAW",probability:draw},
    {market:"1X2",outcome:"AWAY",probability:away},
    {market:"OVER_2_5",outcome:"OVER",probability:over25},
    {market:"OVER_2_5",outcome:"UNDER",probability:1-over25},
    {market:"BTTS",outcome:"YES",probability:btts},
    {market:"BTTS",outcome:"NO",probability:1-btts}
  ];
}
export function normalizeImplied(odds:number[]) {
  if(odds.some(o=>!Number.isFinite(o)||o<=1)) throw new Error("Decimal odds must be greater than 1.");
  const raw=odds.map(o=>1/o),sum=raw.reduce((a,b)=>a+b,0);
  return raw.map(x=>x/sum);
}
export function brier(probabilities:number[], outcomes:number[]) {
  if(probabilities.length!==outcomes.length||!probabilities.length) return null;
  return probabilities.reduce((s,p,i)=>s+(p-outcomes[i])**2,0)/probabilities.length;
}
export function logLoss(probabilities:number[], outcomes:number[]) {
  if(probabilities.length!==outcomes.length||!probabilities.length) return null;
  return -probabilities.reduce((s,p,i)=>s+outcomes[i]*Math.log(Math.max(1e-15,Math.min(1-1e-15,p)))+(1-outcomes[i])*Math.log(Math.max(1e-15,Math.min(1-1e-15,1-p))),0)/probabilities.length;
}
