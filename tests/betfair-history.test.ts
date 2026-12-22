import { describe,it,expect } from "vitest";
import { outcomeForTest } from "../worker/betfair-history-test";
describe("Betfair selection mapping",()=>{
 it("maps only explicitly configured selection IDs",()=>{
  expect(outcomeForTest('{"101":"HOME","102":"DRAW","103":"AWAY"}',"101")).toBe("HOME");
  expect(outcomeForTest('{"101":"HOME"}',"999")).toBeNull();
 });
 it("rejects malformed mapping JSON safely",()=>expect(outcomeForTest("{","101")).toBeNull());
});
