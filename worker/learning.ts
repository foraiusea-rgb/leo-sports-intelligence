import type {EvaluationRow} from "./evaluation";
export interface CalibrationBin {lower:number;upper:number;count:number;meanProbability:number;observedFrequency:number;}
export interface EvaluationRowWithOutcome extends EvaluationRow {actual_outcome?:string|null;}
export interface ModelComparison {candidate:string;baseline:string;pairedFixtures:number;candidateBrier:number;baselineBrier:number;candidateLogLoss:number;baselineLogLoss:number;candidateWins:boolean;}
const expected:Record<string,string[]>={"1X2":["HOME","DRAW","AWAY"],"OVER_2_5":["OVER","UNDER"],"BTTS":["YES","NO"],"CRICKET_MATCH_WIN":["HOME","TIE","AWAY"]};
function sportFor(market:string):string|null{return market==="CRICKET_MATCH_WIN"?"CRICKET":["1X2","OVER_2_5","BTTS"].includes(market)?"FOOTBALL":null;}
function actual(market:string,h:number,a:number,explicit?:string|null):string|null{if(market==="CRICKET_MATCH_WIN"&&explicit&&["HOME","TIE","AWAY"].includes(explicit))return explicit;return market==="1X2"||market==="CRICKET_MATCH_WIN"?(h>a?"HOME":h<a?"AWAY":market==="CRICKET_MATCH_WIN"?"TIE":"DRAW"):market==="OVER_2_5"?(h+a>2.5?"OVER":"UNDER"):market==="BTTS"?(h>0&&a>0?"YES":"NO"):null;}
function validGroup(group:EvaluationRow[],labels:string[],sport:string):{probabilities:Map<string,number>;outcome:string}|null{
 const first=group[0];if(first.sport!==sport||first.home_score===null||first.away_score===null||!Number.isFinite(first.home_score)||!Number.isFinite(first.away_score))return null;
 const outcome=actual(first.market,first.home_score,first.away_score,(first as EvaluationRowWithOutcome).actual_outcome);if(!outcome)return null;
 const probabilities=new Map<string,number>();
 for(const row of group){const p=row.final_probability;if(!labels.includes(row.outcome)||p===null||!Number.isFinite(p)||p<0||p>1||probabilities.has(row.outcome))return null;probabilities.set(row.outcome,p);}
 if(probabilities.size!==labels.length||Math.abs([...probabilities.values()].reduce((a,b)=>a+b,0)-1)>.01)return null;
 return {probabilities,outcome};
}
export function calibrationBins(rows:EvaluationRow[],binCount=10):CalibrationBin[]{
 if(!Number.isInteger(binCount)||binCount<2||binCount>20)throw new Error("Calibration bin count must be between 2 and 20.");
 const observations:{p:number;y:number}[]=[],groups=new Map<string,EvaluationRow[]>();
 for(const row of rows){const key=[row.sport,row.market,row.model_version,row.fixture_id,row.run_id].join("|");const g=groups.get(key)||[];g.push(row);groups.set(key,g);}
 for(const group of groups.values()){const first=group[0],labels=expected[first.market],sport=sportFor(first.market);if(!labels||!sport)continue;const valid=validGroup(group,labels,sport);if(!valid)continue;for(const label of labels)observations.push({p:valid.probabilities.get(label)!,y:label===valid.outcome?1:0});}
 return Array.from({length:binCount},(_,i)=>{const lower=i/binCount,upper=(i+1)/binCount,selected=observations.filter(x=>x.p>=lower&&(i===binCount-1?x.p<=upper:x.p<upper));return {lower,upper,count:selected.length,meanProbability:selected.length?selected.reduce((s,x)=>s+x.p,0)/selected.length:0,observedFrequency:selected.length?selected.reduce((s,x)=>s+x.y,0)/selected.length:0};});
}
function completeProbabilityGroup(group:EvaluationRow[],labels:string[],sport:string):{probabilities:Map<string,number>;outcome:string}|null{
 const first=group[0];if(first.sport!==sport||first.home_score===null||first.away_score===null||!Number.isFinite(first.home_score)||!Number.isFinite(first.away_score))return null;
 const outcome=actual(first.market,first.home_score,first.away_score,(first as EvaluationRowWithOutcome).actual_outcome);if(!outcome)return null;
 const probabilities=new Map<string,number>();
 for(const row of group){const p=row.final_probability;if(!labels.includes(row.outcome)||p===null||!Number.isFinite(p)||p<0||p>1||probabilities.has(row.outcome))return null;probabilities.set(row.outcome,p);}
 if(probabilities.size!==labels.length||Math.abs([...probabilities.values()].reduce((a,b)=>a+b,0)-1)>.01)return null;
 return {probabilities,outcome};
}
function score(groups:Map<string,EvaluationRow[]>,labels:string[],sport:string){
 let brier=0,logLoss=0,n=0;const valid=new Map<string,{probabilities:Map<string,number>;outcome:string}>();
 for(const [id,group] of groups){const item=completeProbabilityGroup(group,labels,sport);if(!item)continue;let score=0;for(const label of labels){const p=item.probabilities.get(label)!;score+=(p-(label===item.outcome?1:0))**2;}brier+=score;logLoss-=Math.log(Math.max(1e-15,item.probabilities.get(item.outcome)!));n++;valid.set(id,item);}
 return {brier:n?brier/n:Infinity,logLoss:n?logLoss/n:Infinity,n,valid};
}
export function compareModelRows(rows:EvaluationRow[],market:string,candidate:string,baseline:string,minFixtures=100):ModelComparison{
 const labels=expected[market],sport=sportFor(market);if(!labels||!sport)throw new Error("Unsupported market for comparison.");
 const models=new Map<string,Map<string,EvaluationRow[]>>();
 for(const row of rows){
  if(row.sport!==sport||row.market!==market||![candidate,baseline].includes(row.model_version))continue;
  const model=models.get(row.model_version)||new Map<string,EvaluationRow[]>(),group=model.get(row.fixture_id)||[];
  group.push(row);model.set(row.fixture_id,group);models.set(row.model_version,model);
 }
 const candidateGroups=models.get(candidate)||new Map(),baselineGroups=models.get(baseline)||new Map();
 const paired=new Map<string,{candidate:EvaluationRow[];baseline:EvaluationRow[]}>();
 for(const [fixtureId,cg] of candidateGroups){const bg=baselineGroups.get(fixtureId);if(!bg)continue;const c=completeProbabilityGroup(cg,labels,sport),b=completeProbabilityGroup(bg,labels,sport);if(!c||!b||c.outcome!==b.outcome)continue;paired.set(fixtureId,{candidate:cg,baseline:bg});}
 const cRows=new Map([...paired].map(([id,x])=>[id,x.candidate])),bRows=new Map([...paired].map(([id,x])=>[id,x.baseline]));
 const cs=score(cRows,labels,sport),bs=score(bRows,labels,sport);
 if(cs.n<minFixtures||bs.n<minFixtures)throw new Error("Insufficient paired verified fixtures: "+Math.min(cs.n,bs.n)+"; minimum required is "+minFixtures+".");
 return {candidate,baseline,pairedFixtures:Math.min(cs.n,bs.n),candidateBrier:cs.brier,baselineBrier:bs.brier,candidateLogLoss:cs.logLoss,baselineLogLoss:bs.logLoss,candidateWins:cs.brier<bs.brier&&cs.logLoss<bs.logLoss};
}

export interface PromotionCandidate {model_version:string;sport:string;market_family:string;status:string;}
export interface PromotionEvidence {candidate_version:string;baseline_version:string;sport:string;market:string;sample_size:number;candidate_wins:number;}
export function isPromotionEligible(candidate:PromotionCandidate|null,evidence:PromotionEvidence|null,version:string,baseline:string,sport:string,market:string):boolean{
 return Boolean(candidate&&evidence&&version!==baseline&&candidate.model_version===version&&candidate.sport===sport&&candidate.market_family===market&&candidate.status==="CANDIDATE"&&evidence.candidate_version===version&&evidence.baseline_version===baseline&&evidence.sport===sport&&evidence.market===market&&Number(evidence.candidate_wins)===1&&Number(evidence.sample_size)>=100);
}
