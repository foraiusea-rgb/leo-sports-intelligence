import type {EvaluationRow} from "./evaluation";
export interface CalibrationBin {lower:number;upper:number;count:number;meanProbability:number;observedFrequency:number;}
export interface ModelComparison {candidate:string;baseline:string;pairedFixtures:number;candidateBrier:number;baselineBrier:number;candidateLogLoss:number;baselineLogLoss:number;candidateWins:boolean;}
const expected:Record<string,string[]>={"1X2":["HOME","DRAW","AWAY"],"OVER_2_5":["OVER","UNDER"],"BTTS":["YES","NO"],"CRICKET_MATCH_WIN":["HOME","TIE","AWAY"]};
function sportFor(market:string):string|null{return market==="CRICKET_MATCH_WIN"?"CRICKET":["1X2","OVER_2_5","BTTS"].includes(market)?"FOOTBALL":null;}
function actual(market:string,h:number,a:number):string|null{return market==="1X2"||market==="CRICKET_MATCH_WIN"?(h>a?"HOME":h<a?"AWAY":market==="CRICKET_MATCH_WIN"?"TIE":"DRAW"):market==="OVER_2_5"?(h+a>2.5?"OVER":"UNDER"):market==="BTTS"?(h>0&&a>0?"YES":"NO"):null;}
function validGroup(group:EvaluationRow[],labels:string[],sport:string):{probabilities:Map<string,number>;outcome:string}|null{
 const first=group[0];if(first.sport!==sport||first.home_score===null||first.away_score===null||!Number.isFinite(first.home_score)||!Number.isFinite(first.away_score))return null;
 const outcome=actual(first.market,first.home_score,first.away_score);if(!outcome)return null;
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
function score(groups:Map<string,Map<string,number>>,actuals:Map<string,string>,labels:string[]){let b=0,l=0,n=0;for(const [id,p] of groups){const y=actuals.get(id);if(!y||labels.some(x=>!p.has(x)))continue;const sum=labels.reduce((s,x)=>s+p.get(x)!,0);if(Math.abs(sum-1)>.01||labels.some(x=>!Number.isFinite(p.get(x))||p.get(x)!<0||p.get(x)!>1))continue;for(const x of labels)b+=(p.get(x)!-(x===y?1:0))**2;l-=Math.log(Math.max(1e-15,p.get(y)!));n++;}return {brier:n?b/n:Infinity,logLoss:n?l/n:Infinity,n};}
export function compareModelRows(rows:EvaluationRow[],market:string,candidate:string,baseline:string,minFixtures=100):ModelComparison{
 const labels=expected[market],sport=sportFor(market);if(!labels||!sport)throw new Error("Unsupported market for comparison.");
 const models=new Map<string,Map<string,Map<string,number>>>(),actuals=new Map<string,string>();
 for(const r of rows){if(r.sport!==sport||r.market!==market||r.model_version!==candidate&&r.model_version!==baseline)continue;const groupKey=[r.fixture_id,r.run_id].join("|");const y=r.home_score===null||r.away_score===null?null:actual(market,r.home_score,r.away_score);if(y)actuals.set(groupKey,y);const model=models.get(r.model_version)||new Map<string,Map<string,number>>(),fixture=model.get(groupKey)||new Map<string,number>();if(labels.includes(r.outcome)&&r.final_probability!==null&&Number.isFinite(r.final_probability))fixture.set(r.outcome,r.final_probability);model.set(groupKey,fixture);models.set(r.model_version,model);}
 const c=models.get(candidate)||new Map(),b=models.get(baseline)||new Map(),ids=[...c.keys()].filter(id=>b.has(id)),cg=new Map(ids.map(id=>[id,c.get(id)!])),bg=new Map(ids.map(id=>[id,b.get(id)!]));
 const cs=score(cg,actuals,labels),bs=score(bg,actuals,labels);
 if(cs.n<minFixtures||bs.n<minFixtures)throw new Error("Insufficient paired verified fixtures: "+Math.min(cs.n,bs.n)+"; minimum required is "+minFixtures+".");
 return {candidate,baseline,pairedFixtures:cs.n,candidateBrier:cs.brier,baselineBrier:bs.brier,candidateLogLoss:cs.logLoss,baselineLogLoss:bs.logLoss,candidateWins:cs.brier<bs.brier&&cs.logLoss<bs.logLoss};
}
