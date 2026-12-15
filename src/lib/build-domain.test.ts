// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { normalizeDomain, pointsToBuild } from "./build-domain";

describe("own domain", () => {
  test("accepts real domains and refuses app domains and junk", () => {
    expect(normalizeDomain(" https://WWW.MyShop.com/path ")).toBe("myshop.com");
    expect(normalizeDomain("shop.noquitai.com")).toBeNull();
    expect(normalizeDomain("127.0.0.1")).toBeNull();
    expect(normalizeDomain("localhost")).toBeNull();
  });
  test("connected only when the domain leads to this exact build", () => {
    expect(pointsToBuild("https://noquitai.com/s/ali-shop", "ali-shop")).toBe(true);
    expect(pointsToBuild('<frame src="https://noquitai.com/s/ali-shop/">', "ali-shop")).toBe(true);
    expect(pointsToBuild("https://ali-shop.noquitai.com/", "ali-shop")).toBe(true);
    expect(pointsToBuild("https://noquitai.com/s/ali-shop-2", "ali-shop")).toBe(false);
    expect(pointsToBuild("https://evil.com/?u=noquitai.com/s/ali-shop", "ali-shop")).toBe(false);
  });
});
