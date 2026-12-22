export type LimitedFormat="T20"|"ODI";
export interface BallObservation {runs:number;legal:boolean;wicket:boolean;over:number;}
export interface BallByBallInput {format:LimitedFormat;homeBalls:BallObservation[];awayBalls:BallObservation[];simulations?:number;seed?:number;minimumBalls?:number;}
export interface BallByBallOutput {market:"CRICKET_MATCH_WIN";format:LimitedFormat;probabilities:{outcome:"HOME"|"TIE"|"AWAY";probability:number}[];simulations:number;homeBallSample:number;awayBallSample:number;method:string;diagnostics:{homeRunRate:number;awayRunRate:number;homeWicketRate:number;awayWicketRate:number;homeLegalBalls:number;awayLegalBalls:number};modelVersion:string;}
function rng(seed:number){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
function validate(rows:BallObservation[],team:string,min:number,overs:number){
 if(rows.length<min)throw new Error(team+" needs at least "+min+" historical deliveries.");
 if(rows.some(x=>!Number.isInteger(x.runs)||x.runs<0||x.runs>20||typeof x.legal!=="boolean"||typeof x.wicket!=="boolean"||!Number.isInteger(x.over)||x.over<0||x.over>=overs))throw new Error(team+" delivery history contains invalid observations.");
 if(!rows.some(x=>x.legal))throw new Error(team+" has no legal-ball observations.");
}
function phase(over:number,overs:number){return Math.min(2,Math.floor(over/(overs/3)));}
function playInnings(pool:BallObservation[],random:()=>number,overs:number,target?:number){
 const phases=[0,1,2].map(p=>pool.filter(x=>phase(x.over,overs)===p));
 const legalCounts=phases.map(x=>x.filter(y=>y.legal).length);
 if(legalCounts.some(n=>n===0))return playInningsFallback(pool,random,overs,target);
 let runs=0,wickets=0,legalBalls=0;
 while(legalBalls<overs*6&&wickets<10&&(target===undefined||runs<=target)){
  const currentOver=Math.floor(legalBalls/6),p=phase(currentOver,overs),sample=phases[p][Math.floor(random()*phases[p].length)];
  runs+=sample.runs;if(sample.wicket)wickets++;
  if(sample.legal)legalBalls++;
 }
 return {runs,wickets,legalBalls};
}
function playInningsFallback(pool:BallObservation[],random:()=>number,overs:number,target?:number){
 let runs=0,wickets=0,legalBalls=0;const legal=pool.filter(x=>x.legal);const source=legal.length?legal:pool;
 while(legalBalls<overs*6&&wickets<10&&(target===undefined||runs<=target)){
  const sample=source[Math.floor(random()*source.length)];runs+=sample.runs;if(sample.wicket)wickets++;if(sample.legal)legalBalls++;
 }
 return {runs,wickets,legalBalls};
}
const mean=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;
export function simulateCricketBallByBall(input:BallByBallInput):BallByBallOutput{
 if(input.format!=="T20"&&input.format!=="ODI")throw new Error("Ball-by-ball engine supports T20 and ODI only; Test cricket requires a separate multi-innings/time-to-draw model.");
 const overs=input.format==="T20"?20:50,min=input.minimumBalls??500,simulations=input.simulations??20000;
 if(!Number.isInteger(min)||min<100||min>100000)throw new Error("minimumBalls must be 100–100,000.");
 if(!Number.isInteger(simulations)||simulations<1000||simulations>100000)throw new Error("simulations must be 1,000–100,000.");
 validate(input.homeBalls,"Home team",min,overs);validate(input.awayBalls,"Away team",min,overs);
 const random=rng(input.seed??20261222);let home=0,tie=0,away=0;
 for(let i=0;i<simulations;i++){
  const homeFirst=random()<0.5;
  const first=playInnings(homeFirst?input.homeBalls:input.awayBalls,random,overs);
  const chase=playInnings(homeFirst?input.awayBalls:input.homeBalls,random,overs,first.runs);
  const homeWon=homeFirst?first.runs>chase.runs:chase.runs>first.runs;
  const awayWon=homeFirst?chase.runs>first.runs:first.runs>chase.runs;
  if(homeWon)home++;else if(awayWon)away++;else tie++;
 }
 const rate=(rows:BallObservation[])=>{const legal=rows.filter(x=>x.legal);return {runs:legal.length?rows.reduce((s,x)=>s+x.runs,0)/(legal.length/6):0,wickets:rows.length?rows.filter(x=>x.wicket).length/rows.length:0,legal:legal.length};};
 const h=rate(input.homeBalls),a=rate(input.awayBalls);
 return {market:"CRICKET_MATCH_WIN",format:input.format,probabilities:[{outcome:"HOME",probability:home/simulations},{outcome:"TIE",probability:tie/simulations},{outcome:"AWAY",probability:away/simulations}],simulations,homeBallSample:input.homeBalls.length,awayBallSample:input.awayBalls.length,method:"Empirical ball-by-ball bootstrap with legal-ball accounting, wicket termination, innings totals and a target chase; toss order randomized. Delivery samples are independent within broad innings phases and are not adjusted for opposition, venue, players, pitch, weather or DLS. Experimental research baseline, not calibrated.",diagnostics:{homeRunRate:h.runs,awayRunRate:a.runs,homeWicketRate:h.wickets,awayWicketRate:a.wickets,homeLegalBalls:h.legal,awayLegalBalls:a.legal},modelVersion:"cricket-ball-by-ball-bootstrap-0.1.0"};
}
