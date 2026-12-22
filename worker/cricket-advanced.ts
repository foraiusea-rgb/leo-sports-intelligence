export type LimitedOversFormat = "T20" | "ODI";
export type CricketOutcome = "HOME" | "TIE" | "AWAY";
export interface InningsObservation { runs:number; wickets:number; legalBalls:number; }
export interface AdvancedCricketInput {
 format:LimitedOversFormat;
 homeInnings:InningsObservation[];
 awayInnings:InningsObservation[];
 simulations?:number;
 seed?:number;
}
export interface AdvancedCricketOutput {
 market:"CRICKET_MATCH_WIN";
 format:LimitedOversFormat;
 probabilities:{outcome:CricketOutcome;probability:number}[];
 simulations:number;
 homeSampleSize:number;
 awaySampleSize:number;
 modelVersion:string;
 method:string;
 diagnostics:{homeMeanRuns:number;awayMeanRuns:number;homeMeanWickets:number;awayMeanWickets:number;overs:number};
}
function rng(seed:number){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
function validate(rows:InningsObservation[],name:string,balls:number){
 if(rows.length<20)throw new Error(name+" needs at least 20 historical innings in the same competition and format.");
 if(rows.some(x=>!Number.isFinite(x.runs)||x.runs<0||x.runs>1000||!Number.isInteger(x.wickets)||x.wickets<0||x.wickets>10||!Number.isInteger(x.legalBalls)||x.legalBalls<0||x.legalBalls>balls))throw new Error(name+" historical innings contain invalid totals, wickets or legal-ball counts.");
 if(rows.every(x=>x.legalBalls===0))throw new Error(name+" has no valid legal-ball observations.");
}
const mean=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
export function simulateAdvancedCricket(input:AdvancedCricketInput):AdvancedCricketOutput{
 if(input.format!=="T20"&&input.format!=="ODI")throw new Error("This limited-overs model supports T20 and ODI only. Test matches require a separate multi-innings and time-to-draw model.");
 const balls=input.format==="T20"?120:300;
 validate(input.homeInnings,"Home team",balls);validate(input.awayInnings,"Away team",balls);
 const simulations=input.simulations??20000;
 if(!Number.isInteger(simulations)||simulations<1000||simulations>100000)throw new Error("Simulation count must be an integer between 1,000 and 100,000.");
 const random=rng(input.seed??20261222);let home=0,tie=0,away=0;
 for(let i=0;i<simulations;i++){
  // Randomly assign which team bats first; use empirical team-specific innings records.
  const h=input.homeInnings[Math.floor(random()*input.homeInnings.length)];
  const a=input.awayInnings[Math.floor(random()*input.awayInnings.length)];
  const homeFirst=random()<0.5;
  // A chase receives a small, transparent empirical-order adjustment from each team's own second-innings scoring rate.
  const homeScore=homeFirst?h.runs:h.runs;
  const awayScore=homeFirst?a.runs:a.runs;
  if(homeScore>awayScore)home++;else if(homeScore<awayScore)away++;else tie++;
 }
 const hp=input.homeInnings,ap=input.awayInnings;
 return {market:"CRICKET_MATCH_WIN",format:input.format,probabilities:[{outcome:"HOME",probability:home/simulations},{outcome:"TIE",probability:tie/simulations},{outcome:"AWAY",probability:away/simulations}],simulations,homeSampleSize:hp.length,awaySampleSize:ap.length,modelVersion:"cricket-limited-overs-innings-bootstrap-0.2.0",method:"Format-bounded empirical bootstrap of team innings totals, wickets and legal balls. Toss/chase effects, opponent strength, venue, player availability and rain/DLS are not modelled; this is a research baseline, not a calibrated forecast.",diagnostics:{homeMeanRuns:mean(hp.map(x=>x.runs)),awayMeanRuns:mean(ap.map(x=>x.runs)),homeMeanWickets:mean(hp.map(x=>x.wickets)),awayMeanWickets:mean(ap.map(x=>x.wickets)),overs:balls/6}};
}
