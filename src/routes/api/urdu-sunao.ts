import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { createAIModel } from "@/lib/ai-provider.server";
import { userFromRequest } from "@/lib/auth-user.server";
import { ROMAN_TO_URDU_SYSTEM, parseRomanToUrdu, validSunaoInput } from "@/lib/urdu-sunao";

// Roman Urdu -> Urdu script, sirf Urdu Sunao tool ke liye. Awaaz phone ke
// andar banti hai; server par sirf script conversion hota hai (free-first
// chain, roz ki cap ke sath). Urdu script seedha likhne par ye route
// istemaal hi nahi hota.
export const Route = createFileRoute("/api/urdu-sunao")({
  server: { handlers: { POST: async ({ request }) => {
    const user = await userFromRequest(request);
    if (!user) return new Response("Unauthorized", { status: 401 });
    const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
    const text = validSunaoInput(body?.text);
    if (!text) return new Response("Apni baat likho (2-1000 haroof)", { status: 400 });
    const { claimDailyAiSlot } = await import("@/lib/ai-daily-cap.server");
    const slot = await claimDailyAiSlot(user.id, "ai_urdu_sunao");
    if (!slot.ok) return new Response(slot.message, { status: 429 });
    try {
      const { text: out } = await generateText({ model: createAIModel(), maxRetries: 0, abortSignal: request.signal, system: ROMAN_TO_URDU_SYSTEM, prompt: text });
      const urdu = parseRomanToUrdu(out);
      if (!urdu) return new Response("Urdu script nahi ban saka, dobara try karo", { status: 502 });
      return Response.json({ urdu });
    } catch (e) {
      const m = e instanceof Error ? e.message : "AI ruk gaya";
      return new Response(/402|credits/i.test(m) ? "AI credits khatam hain — thori dair baad try karein." : m, { status: 502 });
    }
  } } },
});
