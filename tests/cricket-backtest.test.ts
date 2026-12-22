import {describe,expect,it} from "vitest";
import {runCricketChronologicalBacktest,type CricketBacktestFixture,type CricketBacktestInnings} from "../worker/cricket-backtest";
const fixtures:CricketBacktestFixture[]=Array.from({length:21},(_,i)=>({id:"f"+i,competition:"League",format:"T20",startTime:new Date(Date.UTC(2020,0,i+1)).toISOString(),homeTeam:"A",awayTeam:"B",homeScore:180,awayScore:150,winner:"A",verified:true}));
const innings:CricketBacktestInnings[]=fixtures.flatMap((f,i)=>[
 {fixtureId:f.id,competition:"League",format:"T20",startTime:f.startTime,battingTeam:"A",runs:180+i%5,wickets:5,legalBalls:120},
 {fixtureId:f.id,competition:"League",format:"T20",startTime:f.startTime,battingTeam:"B",runs:150+i%5,wickets:7,legalBalls:120}
]);
describe("chronological cricket backtest",()=>{
 it("scores only after sufficient strictly prior team innings exist",()=>{
  const report=runCricketChronologicalBacktest(fixtures,innings,{simulations:1000,minimumPriorInnings:20});
  expect(report.fixturesScored).toBe(1);
  expect(report.rows[0].fixtureId).toBe("f20");
  expect(report.rows[0].homeHistory).toBe(20);
  expect(report.rows[0].awayHistory).toBe(20);
  expect(report.skipped.insufficientHistory).toBe(20);
 });
 it("does not use future innings",()=>{
  const target=fixtures[20];
  const future={fixtureId:"future",competition:"League",format:"T20",startTime:"2022-01-01T00:00:00.000Z",battingTeam:"A",runs:999,wickets:0,legalBalls:120};
  const only19=innings.filter(x=>x.battingTeam!=="A"||x.fixtureId!=="f0").concat(future);
  const report=runCricketChronologicalBacktest([target],only19,{simulations:1000,minimumPriorInnings:20});
  expect(report.fixturesScored).toBe(0);
  expect(report.skipped.insufficientHistory).toBe(1);
 });
 it("uses explicit winner metadata for super-over outcomes",()=>{
  const data=fixtures.slice(0,21).map((f,i)=>({...f,winner:i===20?"B":"A",homeScore:150,awayScore:150}));
  const report=runCricketChronologicalBacktest(data,innings,{simulations:1000});
  expect(report.rows[0].actual).toBe("AWAY");
 });
 it("excludes unverified results and unsupported formats",()=>{
  const input=[{...fixtures[20],verified:false},{...fixtures[20],id:"test",format:"TEST"}];
  const report=runCricketChronologicalBacktest(input,innings,{simulations:1000});
  expect(report.skipped.unverified).toBe(1);
  expect(report.skipped.unsupportedFormat).toBe(1);
 });
 it("rejects unsafe simulation limits",()=>{
  expect(()=>runCricketChronologicalBacktest(fixtures,innings,{simulations:100})).toThrow(/1,000 and 10,000/);
 });
});
