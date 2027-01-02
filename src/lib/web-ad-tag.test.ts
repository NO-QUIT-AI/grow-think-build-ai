import { describe, expect, test } from "bun:test";
import { MONETAG_DIRECT_LINK_URL, webAdCopy } from "./web-ad-tag";

describe("web ad (Direct Link ad-screen fix)", () => {
  test("Direct Link zone 11883852 hai, https hai", () => {
    expect(MONETAG_DIRECT_LINK_URL).toBe("https://omg10.com/4/11883852");
  });

  test("download screen: file milne ki baat pehle, ad saaf likha hai", () => {
    const copy = webAdCopy("ur", "download");
    expect(copy.title).toContain("Download ho gaya");
    expect(copy.body).toContain("sponsored ad");
    expect(copy.continueLabel).toBe("Continue");
    expect(copy.sponsoredLabel).toBe("Sponsored ad");
  });

  test("coin-mining screen: coins milne ki baat hai", () => {
    const copy = webAdCopy("en", "coin-mining");
    expect(copy.title).toContain("Coins");
    expect(copy.body).toContain("Coins");
  });

  test("selected language: Arabic copy Arabic mein, ajnabi lang par English/Roman fallback", () => {
    expect(webAdCopy("ar", "download").closeLabel).toBe("إغلاق");
    expect(webAdCopy("xx", "download").title).toContain("Download ho gaya");
  });
});
