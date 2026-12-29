import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { createAIModel } from "@/lib/ai-provider.server";
import { userFromRequest } from "@/lib/auth-user.server";
import { BOSS_MESSAGE_SYSTEM, parseBossMessage, validBossInput } from "@/lib/boss-message";
export const Route = createFileRoute("/api/boss-message")({
  server: { handlers: { POST: async ({ request }) => {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    const user = token ? await userFromRequest(request) : null;
    if (!user) return new Response("Unauthorized", { status: 401 });
    const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
    const text = validBossInput(body?.text);
    if (!text) return new Response("Apni baat Roman Urdu mein likho (3-1000 haroof)", { status: 400 });
    const { claimDailyAiSlot } = await import("@/lib/ai-daily-cap.server");
    const slot = await claimDailyAiSlot(user.id, "ai_boss_message");
    if (!slot.ok) return new Response(slot.message, { status: 429 });
    try {
      const { text: out } = await generateText({ model: createAIModel(), maxRetries: 0, abortSignal: request.signal, system: BOSS_MESSAGE_SYSTEM, prompt: text });
      const parsed = parseBossMessage(out);
      if (!parsed) return new Response("AI ne sahi jawab nahi diya, dobara try karo", { status: 502 });
      return Response.json(parsed);
    } catch (e) {
      const m = e instanceof Error ? e.message : "AI ruk gaya";
      return new Response(/402|credits/i.test(m) ? "AI credits khatam hain — thori dair baad try karein." : m, { status: 502 });
    }
  } } },
});
