import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { createAIModel } from "@/lib/ai-provider.server";
import { userFromRequest } from "@/lib/auth-user.server";
import { LEARN_FROM_AI_SYSTEM, parseLearnLesson, validLearnInput, containsPrivateData, lessonMemoryContent } from "@/lib/learn-from-ai";
export const Route = createFileRoute("/api/learn-from-ai")({
  server: { handlers: { POST: async ({ request }) => {
    const user = await userFromRequest(request);
    if (!user) return new Response("Unauthorized", { status: 401 });
    const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
    const text = validLearnInput(body?.text);
    if (!text) return new Response("Apna sawal ya seekhne ka goal likho (3-1000 haroof)", { status: 400 });
    if (containsPrivateData(text)) return new Response("Is mein private maloomat lagti hai (email/phone/password) — wo hata kar dobara likho. Private baat memory mein save nahi hoti.", { status: 400 });
    const { claimDailyAiSlot } = await import("@/lib/ai-daily-cap.server");
    const slot = await claimDailyAiSlot(user.id, "ai_learn_from_ai");
    if (!slot.ok) return new Response(slot.message, { status: 429 });
    try {
      const { text: out } = await generateText({ model: createAIModel(), maxRetries: 0, abortSignal: request.signal, system: LEARN_FROM_AI_SYSTEM, prompt: text });
      const lesson = parseLearnLesson(out);
      if (!lesson) return new Response("AI ne sahi jawab nahi diya, dobara try karo", { status: 502 });
      // Seekhi hui skill user ki apni knowledge base (memory) mein save —
      // sirf generalized template, private data upar hi ruk gaya.
      let saved = false;
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.from("knowledge").insert({
          user_id: user.id,
          topic: lesson.skill,
          content: lessonMemoryContent(lesson),
          tags: ["how-to-learn", ...lesson.tags].slice(0, 5),
          confidence: 0.8,
        });
        saved = !error;
      } catch { saved = false; }
      return Response.json({ ...lesson, saved });
    } catch (e) {
      const m = e instanceof Error ? e.message : "AI ruk gaya";
      return new Response(/402|credits/i.test(m) ? "AI credits khatam hain — thori dair baad try karein." : m, { status: 502 });
    }
  } } },
});
