
import {describe,expect,test} from "bun:test";
import {aabFiles,validateAab} from "./play-aab";
const ok={appName:"My Shop",packageId:"com.myshop.app",siteUrl:"https://noquitai.com/s/my-shop",versionName:"1.0.0",versionCode:1};
describe("play aab",()=>{
 test("valid",()=>expect(validateAab(ok)).toEqual([]));
 test("rejects bad package/http",()=>expect(validateAab({...ok,packageId:"My Shop",siteUrl:"http://x.com"}).length).toBe(2));
 test("pack has workflow, no key",()=>{const f=aabFiles(ok);expect(f[".github/workflows/build-aab.yml"]).toContain("bundleRelease");expect(Object.keys(f).some(k=>k.endsWith(".aab")||k.endsWith(".keystore"))).toBe(false);expect(f["README-AAB.md"]).toContain("nakli AAB nahi")});
 test("workflow decode tolerant + readme base64 guide",()=>{const f=aabFiles(ok);const y=f[".github/workflows/build-aab.yml"];expect(y).toContain("tr -d '[:space:]'");expect(y).toContain("sahi base64 nahi hai");expect(y).not.toContain('echo "$KS" | base64 -d');expect(f["README-AAB.md"]).toContain("base64 -w0");expect(f["README-AAB.md"]).toContain("invalid input")});
 test("capacitor config uses user site/package",()=>{const f=aabFiles(ok);expect(f["capacitor.config.ts"]).toContain("com.myshop.app");expect(f["capacitor.config.ts"]).toContain(ok.siteUrl)});
});
