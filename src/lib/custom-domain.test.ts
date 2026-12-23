// @ts-nocheck
import { describe, expect, test } from "bun:test";
import {
  dnsRecordsFor,
  isServableCustomHost,
  mapCloudflareStatus,
  normalizeCustomHostname,
  parseCloudflareHostname,
  withinFreeLimit,
} from "./custom-domain";
import {
  createCloudflareHostname,
  customDomainConfig,
  deleteCloudflareHostname,
} from "./custom-domain.server";
import { handleCustomDomainRequest } from "../../cloudflare/custom-domain-worker.mjs";

describe("normalizeCustomHostname", () => {
  test("apex becomes www, chosen subdomain kept", () => {
    expect(normalizeCustomHostname(" https://MyShop.com/path ")).toBe("www.myshop.com");
    expect(normalizeCustomHostname("www.myshop.com")).toBe("www.myshop.com");
    expect(normalizeCustomHostname("shop.myshop.com")).toBe("shop.myshop.com");
  });
  test("refuses our domains, IPs, junk and punycode look-alikes", () => {
    expect(normalizeCustomHostname("noquitai.com")).toBeNull();
    expect(normalizeCustomHostname("evil.noquitai.com")).toBeNull();
    expect(normalizeCustomHostname("x.lovable.app")).toBeNull();
    expect(normalizeCustomHostname("127.0.0.1")).toBeNull();
    expect(normalizeCustomHostname("localhost")).toBeNull();
    expect(normalizeCustomHostname("xn--myshop-9ta.com")).toBeNull();
    expect(normalizeCustomHostname("not a domain")).toBeNull();
  });
});

describe("activation safety", () => {
  test("active only when ownership AND ssl are both active", () => {
    expect(mapCloudflareStatus({ status: "active", sslStatus: "active" })).toBe("active");
    expect(mapCloudflareStatus({ status: "pending", sslStatus: "active" })).toBe("pending");
    expect(mapCloudflareStatus({ status: "active", sslStatus: "pending_validation" })).toBe("pending");
    expect(mapCloudflareStatus({ status: "moved", sslStatus: "active" })).toBe("failed");
  });
  test("free limit guard stops hostname 101 unless paid allowed", () => {
    expect(withinFreeLimit(99, false)).toBe(true);
    expect(withinFreeLimit(100, false)).toBe(false);
    expect(withinFreeLimit(100, true)).toBe(true);
  });
  test("own hosts are never servable custom hosts", () => {
    expect(isServableCustomHost("www.myshop.com")).toBe(true);
    expect(isServableCustomHost("sites.noquitai.com")).toBe(false);
    expect(isServableCustomHost("noquitai.com")).toBe(false);
  });
});

describe("dns records + cloudflare parse", () => {
  test("records include point, ownership and ssl when known", () => {
    const records = dnsRecordsFor("www.myshop.com", {
      ownershipName: "_cf-custom-hostname.www.myshop.com",
      ownershipValue: "token-1",
      sslName: "_acme-challenge.www.myshop.com",
      sslValue: "token-2",
    });
    expect(records).toEqual([
      { type: "CNAME", name: "www.myshop.com", value: "sites.noquitai.com", purpose: "point" },
      { type: "TXT", name: "_cf-custom-hostname.www.myshop.com", value: "token-1", purpose: "ownership" },
      { type: "TXT", name: "_acme-challenge.www.myshop.com", value: "token-2", purpose: "ssl" },
    ]);
  });
  test("parses cloudflare result defensively", () => {
    const parsed = parseCloudflareHostname({
      id: "cf1",
      hostname: "WWW.MyShop.com",
      status: "pending",
      ssl: { status: "pending_validation", validation_records: [{ txt_name: "_acme-challenge.www.myshop.com", txt_value: "v2" }] },
      ownership_verification: { name: "_cf-custom-hostname.www.myshop.com", value: "v1" },
    });
    expect(parsed?.hostname).toBe("www.myshop.com");
    expect(parsed?.ownershipValue).toBe("v1");
    expect(parsed?.sslValue).toBe("v2");
    expect(parseCloudflareHostname(null)).toBeNull();
    expect(parseCloudflareHostname({ id: 1 })).toBeNull();
  });
});

describe("config gate", () => {
  test("off by default and without secrets; on only with flag + both secrets", () => {
    expect(customDomainConfig({}).enabled).toBe(false);
    expect(customDomainConfig({ CUSTOM_DOMAINS_ENABLED: "true" }).enabled).toBe(false);
    const on = customDomainConfig({
      CUSTOM_DOMAINS_ENABLED: "true",
      CLOUDFLARE_ZONE_ID: "zone",
      CLOUDFLARE_API_TOKEN: "secret",
    });
    expect(on.enabled).toBe(true);
    if (on.enabled) expect(on.allowPaid).toBe(false);
  });
});

describe("cloudflare client (mock fetch, no network)", () => {
  const config = { enabled: true, zoneId: "zone1", apiToken: "secret", allowPaid: false };
  test("create posts hostname with txt ssl and parses reply", async () => {
    let seen;
    const fakeFetch = async (url, init) => {
      seen = { url, init };
      return Response.json({
        success: true,
        result: { id: "cf1", hostname: "www.myshop.com", status: "pending", ssl: { status: "pending_validation" } },
      });
    };
    const host = await createCloudflareHostname(config, "www.myshop.com", fakeFetch);
    expect(host.id).toBe("cf1");
    expect(seen.url).toContain("/zones/zone1/custom_hostnames");
    expect(JSON.parse(seen.init.body).hostname).toBe("www.myshop.com");
    expect(JSON.parse(seen.init.body).ssl.method).toBe("txt");
  });
  test("api error surfaces message without token; delete calls DELETE", async () => {
    const errFetch = async () =>
      Response.json({ success: false, errors: [{ code: 1406, message: "hostname already exists" }] }, { status: 400 });
    await expect(createCloudflareHostname(config, "www.myshop.com", errFetch)).rejects.toThrow("hostname already exists");
    let method;
    await deleteCloudflareHostname(config, "cf1", async (_url, init) => {
      method = init.method;
      return Response.json({ success: true, result: { id: "cf1" } });
    });
    expect(method).toBe("DELETE");
  });
});

describe("worker serving", () => {
  const env = { SUPABASE_URL: "https://db.example", SUPABASE_PUBLISHABLE_KEY: "anon" };
  test("active domain serves build html at user's host, no sandbox CSP", async () => {
    const fakeFetch = async (url) => {
      if (String(url).includes("get_custom_domain_slug")) return Response.json("ali-shop");
      expect(String(url)).toBe("https://noquitai.com/s/ali-shop");
      return new Response("<h1>Ali Shop</h1>", { headers: { "content-security-policy": "sandbox" } });
    };
    const res = await handleCustomDomainRequest(new Request("https://www.myshop.com/"), env, fakeFetch);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Ali Shop");
    expect(res.headers.get("content-security-policy")).toBeNull();
  });
  test("unknown/pending domain and own hosts 404, POST refused", async () => {
    const nullFetch = async () => Response.json(null);
    expect((await handleCustomDomainRequest(new Request("https://www.myshop.com/"), env, nullFetch)).status).toBe(404);
    expect((await handleCustomDomainRequest(new Request("https://sites.noquitai.com/"), env, nullFetch)).status).toBe(404);
    expect(
      (await handleCustomDomainRequest(new Request("https://www.myshop.com/", { method: "POST" }), env, nullFetch)).status,
    ).toBe(405);
  });
});
