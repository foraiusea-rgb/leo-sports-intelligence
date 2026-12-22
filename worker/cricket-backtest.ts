import {simulateAdvancedCricket, type InningsObservation, type LimitedOversFormat} from "./cricket-advanced";
export interface CricketBacktestFixture {
 id:string;competition:string;format:string;startTime:string;homeTeam:string;awayTeam:string;
 homeScore:number|null;awayScore:number|null;winner:string|null;verified:boolean;
}
export interface CricketBacktestInnings extends InningsObservation {
 fixtureId:string;competition:string;format:string;startTime:string;battingTeam:string;
}
export interface CricketBacktestOptions {simulations?:number;minimumPriorInnings?:number;seed?:number;}
export interface CricketBacktestRow {
 fixtureId:string;startTime:string;format:LimitedOversFormat;homeTeam:string;awayTeam:string;
 actual:"HOME"|"TIE"|"AWAY";probabilities:{outcome:"HOME"|"TIE"|"AWAY";probability:number}[];
 homeHistory:number;awayHistory:number;
}
export interface CricketBacktestReport {
 sport:"CRICKET";market:"CRICKET_MATCH_WIN";modelVersion:string;fixturesScored:number;
 skipped:{unverified:number;unsupportedFormat:number;invalidResult:number;insufficientHistory:number};
 brierScore:number;logLoss:number;rows:CricketBacktestRow[];
 methodology:string;
}
export function runCricketChronologicalBacktest(fixtures:CricketBacktestFixture[],innings:CricketBacktestInnings[],options:CricketBacktestOptions={}):CricketBacktestReport{
 const minimum=options.minimumPriorInnings??20,simulations=options.simulations??2000;
 if(!Number.isInteger(minimum)||minimum<20||minimum>300)throw new Error("minimumPriorInnings must be an integer from 20 to 300.");
 if(!Number.isInteger(simulations)||simulations<1000||simulations>10000)throw new Error("Backtest simulations must be an integer from 1,000 to 10,000.");
 const sorted=[...fixtures].sort((a,b)=>a.startTime.localeCompare(b.startTime)||a.id.localeCompare(b.id));
 const validInnings=innings.filter(x=>Number.isFinite(Date.parse(x.startTime))&&Number.isFinite(x.runs)&&Number.isInteger(x.wickets)&&Number.isInteger(x.legalBalls));
 const rows:CricketBacktestRow[]=[];
 const skipped={unverified:0,unsupportedFormat:0,invalidResult:0,insufficientHistory:0};
 for(let index=0;index<sorted.length;index++){
  const fixture=sorted[index];
  if(!fixture.verified){skipped.unverified++;continue;}
  if(fixture.format!=="T20"&&fixture.format!=="ODI"){skipped.unsupportedFormat++;continue;}
  if(!Number.isFinite(Date.parse(fixture.startTime))||fixture.homeScore===null||fixture.awayScore===null||!Number.isFinite(fixture.homeScore)||!Number.isFinite(fixture.awayScore)){skipped.invalidResult++;continue;}
  const prior=validInnings.filter(x=>x.competition===fixture.competition&&x.format===fixture.format&&x.startTime<fixture.startTime&&x.fixtureId!==fixture.id).sort((a,b)=>a.startTime.localeCompare(b.startTime));
  const home=prior.filter(x=>x.battingTeam===fixture.homeTeam).slice(-300);
  const away=prior.filter(x=>x.battingTeam===fixture.awayTeam).slice(-300);
  if(home.length<minimum||away.length<minimum){skipped.insufficientHistory++;continue;}
  const output=simulateAdvancedCricket({format:fixture.format as LimitedOversFormat,homeInnings:home,awayInnings:away,simulations,seed:(options.seed??20261222)+index});
  const actual=fixture.winner===fixture.homeTeam?"HOME":fixture.winner===fixture.awayTeam?"AWAY":fixture.winner===null?(fixture.homeScore>fixture.awayScore?"HOME":fixture.homeScore<fixture.awayScore?"AWAY":"TIE"):null;
  if(!actual){skipped.invalidResult++;continue;}
  rows.push({fixtureId:fixture.id,startTime:fixture.startTime,format:fixture.format as LimitedOversFormat,homeTeam:fixture.homeTeam,awayTeam:fixture.awayTeam,actual,probabilities:output.probabilities,homeHistory:home.length,awayHistory:away.length});
 }
 let brier=0,logLoss=0;
 for(const row of rows){for(const p of row.probabilities){const y=p.outcome===row.actual?1:0;brier+=(p.probability-y)**2;}const actual=row.probabilities.find(x=>x.outcome===row.actual)!;logLoss-=Math.log(Math.max(1e-15,actual.probability));}
 return {sport:"CRICKET",market:"CRICKET_MATCH_WIN",modelVersion:"cricket-limited-overs-innings-bootstrap-0.2.0",fixturesScored:rows.length,skipped,brierScore:rows.length?brier/rows.length:0,logLoss:rows.length?logLoss/rows.length:0,rows,methodology:"Chronological walk-forward by competition and format. Each fixture uses only verified, strictly earlier innings for the same batting team. T20/ODI only. No future innings, post-match data or model snapshots are used. The underlying innings bootstrap remains experimental and omits toss/chase, opposition, venue, player and DLS effects."};
}
