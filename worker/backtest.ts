import {footballProbabilities} from "./math";
export interface HistoricalMatch {fixture_id:string;competition:string;start_time:string;home_team:string;away_team:string;home_score:number;away_score:number;}
export interface BacktestOptions {from?:string;to?:string;minTeamMatches?:number;minLeagueMatches?:number;}
export interface BacktestResult {modelVersion:string;method:string;fixturesConsidered:number;fixturesScored:number;skipped:{insufficientHistory:number;invalid:number};markets:Array<{market:string;fixturesScored:number;brierScore:number;logLoss:number}>;predictions:Array<{fixture_id:string;start_time:string;lambda_home:number;lambda_away:number;market:string;outcome:string;probability:number;actual:string}>;}
const outcomes=(m:string,h:number,a:number)=>m==="1X2"?(h>a?"HOME":h<a?"AWAY":"DRAW"):m==="OVER_2_5"?(h+a>2.5?"OVER":"UNDER"):(h>0&&a>0?"YES":"NO");
export function runChronologicalBacktest(matches:HistoricalMatch[],options:BacktestOptions={}):BacktestResult {
 const minTeam=options.minTeamMatches??3,minLeague=options.minLeagueMatches??12;
 if(!Number.isInteger(minTeam)||minTeam<1||!Number.isInteger(minLeague)||minLeague<1)throw new Error("History thresholds must be positive integers.");
 const valid=matches.filter(m=>m.fixture_id&&m.competition&&m.home_team&&m.away_team&&Number.isFinite(Date.parse(m.start_time))&&Number.isInteger(m.home_score)&&Number.isInteger(m.away_score)&&m.home_score>=0&&m.away_score>=0).sort((a,b)=>a.start_time.localeCompare(b.start_time)||a.fixture_id.localeCompare(b.fixture_id));
 const history:HistoricalMatch[]=[];const predictions:BacktestResult["predictions"]=[];let insufficient=0,invalid=matches.length-valid.length,considered=0;
 for(const match of valid){
  if(options.from&&match.start_time<options.from)continue;if(options.to&&match.start_time>=options.to)continue;considered++;
  const prior=history.filter(x=>x.competition===match.competition&&x.start_time<match.start_time);
  const teamRows=(team:string)=>prior.filter(x=>x.home_team===team||x.away_team===team);
  const homeHistory=teamRows(match.home_team),awayHistory=teamRows(match.away_team);
  if(prior.length<minLeague||homeHistory.length<minTeam||awayHistory.length<minTeam){insufficient++;history.push(match);continue;}
  const avg=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const homeLeague=avg(prior.map(x=>x.home_score)),awayLeague=avg(prior.map(x=>x.away_score));
  if(homeLeague<=0||awayLeague<=0){insufficient++;history.push(match);continue;}
  const gf=(team:string,xs:HistoricalMatch[])=>xs.map(x=>x.home_team===team?x.home_score:x.away_score);
  const ga=(team:string,xs:HistoricalMatch[])=>xs.map(x=>x.home_team===team?x.away_score:x.home_score);
  const homeGF=avg(gf(match.home_team,homeHistory)),homeGA=avg(ga(match.home_team,homeHistory));
  const awayGF=avg(gf(match.away_team,awayHistory)),awayGA=avg(ga(match.away_team,awayHistory));
  const lh=Math.max(.15,Math.min(5,homeLeague*(homeGF/homeLeague)*(awayGA/homeLeague)));
  const la=Math.max(.15,Math.min(5,awayLeague*(awayGF/awayLeague)*(homeGA/awayLeague)));
  const outputs=footballProbabilities(lh,la);
  for(const p of outputs)predictions.push({fixture_id:match.fixture_id,start_time:match.start_time,lambda_home:lh,lambda_away:la,market:p.market,outcome:p.outcome,probability:p.probability,actual:outcomes(p.market,match.home_score,match.away_score)});
  history.push(match);
 }
 const markets=["1X2","OVER_2_5","BTTS"].map(market=>{
  const groups=new Map<string,typeof predictions>();for(const p of predictions.filter(x=>x.market===market)){const a=groups.get(p.fixture_id)||[];a.push(p);groups.set(p.fixture_id,a);}
  let brier=0,loss=0,count=0;
  for(const group of groups.values()){if(group.length!==(market==="1X2"?3:2))continue;const sum=group.reduce((s,p)=>s+p.probability,0);if(Math.abs(sum-1)>.01)continue;for(const p of group){const y=p.outcome===p.actual?1:0;brier+=(p.probability-y)**2; if(y)loss-=Math.log(Math.max(1e-15,p.probability));}count++;}
  const dimensions=market==="1X2"?3:2;return {market,fixturesScored:count,brierScore:count?brier/count:0,logLoss:count?loss/count:0};
 });
 return {modelVersion:"football-rolling-goals-poisson-0.1.0",method:"Chronological walk-forward rolling team goals-for/goals-against Poisson baseline. Only earlier completed matches in the same competition are used; no xG, odds, injuries or future observations are used. Estimates are experimental.",fixturesConsidered:considered,fixturesScored:markets[0].fixturesScored,skipped:{insufficientHistory:insufficient,invalid},markets,predictions};
}
