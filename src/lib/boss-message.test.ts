import {describe,expect,test} from "bun:test";
import {parseBossMessage,validBossInput,BOSS_MESSAGE_SYSTEM} from "./boss-message";
describe("boss-message",()=>{
 test("parses json",()=>{expect(parseBossMessage('x {"english":"Sorry, late.","urdu":"Maafi, dair hogi.","question":""} y')?.english).toBe("Sorry, late.")});
 test("rejects junk",()=>{expect(parseBossMessage("hello")).toBeNull()});
 test("input limits",()=>{expect(validBossInput(" hi ")).toBeNull();expect(validBossInput("boss ko bolo chutti chahiye")).toContain("chutti");expect(validBossInput("x".repeat(1001))).toBeNull()});
 test("prompt guards",()=>{expect(BOSS_MESSAGE_SYSTEM).toContain("Devanagari kabhi nahi");expect(BOSS_MESSAGE_SYSTEM).toContain("jhooti wajah")});
});
