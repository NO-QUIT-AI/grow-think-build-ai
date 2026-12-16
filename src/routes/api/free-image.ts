import { createFileRoute } from "@tanstack/react-router";
import { userFromRequest } from "@/lib/auth-user.server";
import { serverImage } from "@/lib/free-image.server";

/** Authenticated image fallback; the Pollinations secret stays on the server. */
export const Route = createFileRoute("/api/free-image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await userFromRequest(request);
        if (!user) return new Response("Unauthorized", { status: 401 });
        const body = await request.json().catch(() => null) as { prompt?: unknown } | null;
        const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 1000) : "";
        if (!prompt) return new Response("An image prompt is required", { status: 400 });
        const { claimPhotoSlot } = await import("@/lib/photo-cooldown.server");
        const slot = await claimPhotoSlot(user.id, "free_photo_server");
        if (!slot.ok) {
          return Response.json(
            { error: slot.message, waitSeconds: slot.waitSeconds },
            { status: 429, headers: { "Retry-After": String(slot.waitSeconds), "Cache-Control": "private, no-store" } },
          );
        }
        const result = await serverImage(prompt);
        const headers = new Headers(result.headers);
        headers.set("cache-control", "private, no-store");
        return new Response(result.body, { status: result.status, headers });
      },
    },
  },
});
