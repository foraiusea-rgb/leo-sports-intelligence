export interface FootballEventRow { teamName:string; corners:number|null; yellowCards:number|null; redCards:number|null; }
export interface FootballEventInput { homeTeam:string; awayTeam:string; homeHistory:FootballEventRow[]; awayHistory:FootballEventRow[]; minimumMatches?:number; }
function mean(values:number[]):number { return values.reduce((a,b)=>a+b,0)/values.length; }
function poissonOver(lambda:number,line:number):number {
 if(!(lambda>=0)||!Number.isFinite(lambda))throw new Error("Invalid expected event count.");
 const cutoff=Math.floor(line);
 let p=Math.exp(-lambda),cdf=p;
 for(let k=1;k<=cutoff;k++){p*=lambda/k;cdf+=p;}
 return Math.max(0,Math.min(1,1-cdf));
}
export function estimateFootballEventMarkets(input:FootballEventInput){
 const minimum=input.minimumMatches??5;
 if(!Number.isInteger(minimum)||minimum<3||minimum>100)throw new Error("minimumMatches must be 3–100.");
 if(input.homeHistory.length<minimum||input.awayHistory.length<minimum)throw new Error(`Insufficient event history: home ${input.homeHistory.length}/${minimum}, away ${input.awayHistory.length}/${minimum}.`);
 const average=(rows:FootballEventRow[],key:"corners"|"yellowCards"|"redCards")=>{
  const vals=rows.map(x=>x[key]).filter((x):x is number=>x!==null&&Number.isFinite(x)&&x>=0);
  if(vals.length<minimum)throw new Error(`Insufficient ${key} observations for one or both teams.`);
  return mean(vals);
 };
 const homeCorners=average(input.homeHistory,"corners"),awayCorners=average(input.awayHistory,"corners");
 const homeCards=average(input.homeHistory,"yellowCards")+average(input.homeHistory,"redCards");
 const awayCards=average(input.awayHistory,"yellowCards")+average(input.awayHistory,"redCards");
 const cornersLambda=homeCorners+awayCorners,cardsLambda=homeCards+awayCards;
 const markets=[
  ...[8.5,9.5,10.5].map(line=>({market:`CORNERS_OU_${String(line).replace(".","_")}`,line,expected:cornersLambda,over:poissonOver(cornersLambda,line)})),
  ...[2.5,3.5,4.5].map(line=>({market:`CARDS_OU_${String(line).replace(".","_")}`,line,expected:cardsLambda,over:poissonOver(cardsLambda,line)}))
 ];
 return {modelVersion:"leo-football-event-counts-poisson-v1",history:{homeMatches:input.homeHistory.length,awayMatches:input.awayHistory.length},expected:{corners:cornersLambda,cards:cardsLambda},markets:markets.map(m=>({market:m.market,expected_total:m.expected,line:m.line,outcomes:[{outcome:"OVER",probability:m.over},{outcome:"UNDER",probability:1-m.over}]})),method:"Independent Poisson totals from prior team-level event averages. Requires event-derived StatsBomb observations; no venue, opponent, referee, tactical or lineup adjustment. Experimental and uncalibrated."};
}
