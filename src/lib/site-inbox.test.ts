// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { injectSiteInbox, parseSiteEvent, summarizeAnalytics } from "./site-inbox";
describe("site inbox",()=>{
 test("parses form and drops secret fields",()=>{const e=parseSiteEvent({subdomain:"Ali-Shop",kind:"form",fields:{name:"Ali",phone:"123",password:"x"}});expect(e?.subdomain).toBe("ali-shop");expect(e?.fields).toEqual({name:"Ali",phone:"123"})});
 test("rejects bad slug/empty form",()=>{expect(parseSiteEvent({subdomain:"../x",kind:"pageview"})).toBeNull();expect(parseSiteEvent({subdomain:"ali-shop",kind:"form",fields:{}})).toBeNull()});
 test("injects once",()=>{const h=injectSiteInbox("<body>hi</body>","ali-shop");expect(h).toContain("data-nqai-site-inbox");expect(injectSiteInbox(h,"ali-shop")).toBe(h)});
 test("injected script skips login/tool forms and defers reset",()=>{const h=injectSiteInbox("<body>hi</body>","ali-shop");expect(h).toContain('input[type="password"]');expect(h).toContain("looksOrder");expect(h).toContain("setTimeout(function()")});
 test("summarizes",()=>{const now=new Date("2026-12-22T12:00:00Z");const s=summarizeAnalytics([{kind:"pageview",created_at:"2026-12-22T11:00:00Z"},{kind:"whatsapp_click",created_at:"2026-12-01T11:00:00Z"}],now);expect(s.viewsToday).toBe(1);expect(s.whatsapp30d).toBe(1)});
});
