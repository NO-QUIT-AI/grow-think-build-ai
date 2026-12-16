// @ts-expect-error Bun's test runner is available at test time.
import { afterEach, describe, expect, it, mock } from "bun:test";
import { fetchPollinationsImage, pollinationsImageUrl } from "./pollinations.server";

const originalFetch = globalThis.fetch;
const originalKey = process.env["POLLINATIONS_API_KEY"];
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env["POLLINATIONS_API_KEY"];
  else process.env["POLLINATIONS_API_KEY"] = originalKey;
});

describe("Pollinations server access", () => {
  it("keeps the key out of image URLs", () => {
    const url = new URL(pollinationsImageUrl({ prompt: "red & blue painting", seed: 7 }));
    expect(url.origin).toBe("https://gen.pollinations.ai");
    expect(url.pathname).toBe("/image/red%20%26%20blue%20painting");
    expect(url.searchParams.get("model")).toBe("flux");
    expect(url.searchParams.has("key")).toBe(false);
    expect(url.searchParams.has("token")).toBe(false);
  });

  it("sends the saved key only in the server authorization header", async () => {
    process.env["POLLINATIONS_API_KEY"] = "test-pollinations-key";
    const fetchMock = mock(async () => new Response("image"));
    globalThis.fetch = fetchMock as typeof fetch;
    await fetchPollinationsImage({ prompt: "mountain", seed: 7 });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).not.toContain("test-pollinations-key");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-pollinations-key");
  });

  it("supports image editing without exposing credentials in the source URL", () => {
    const url = new URL(pollinationsImageUrl({ prompt: "clean this photo", model: "kontext", imageUrl: "https://example.com/photo.png" }));
    expect(url.searchParams.get("model")).toBe("kontext");
    expect(url.searchParams.get("image")).toBe("https://example.com/photo.png");
  });
});
