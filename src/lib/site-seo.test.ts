import {describe,expect,test} from "bun:test";import {injectSiteSeo} from "./site-seo";
describe("seo",()=>{test("adds og",()=>{const h=injectSiteSeo("<html><head><title>My Shop</title></head><body>x</body></html>","myshop");expect(h).toContain("og:title");expect(h).toContain("My Shop");expect(injectSiteSeo(h,"myshop")).toBe(h)})});
