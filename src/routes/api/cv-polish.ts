import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";

import { createAIModel } from "@/lib/ai-provider.server";
import { userFromRequest } from "@/lib/auth-user.server";
import { LANGUAGES, type Lang } from "@/i18n/translations";

type Body = { data?: Record<string, unknown>; lang?: unknown };

const LANGUAGE_NAMES: Record<Lang, string> = { en: "English", ur: "Urdu", hi: "Hindi", ar: "Arabic" };

function validLang(value: unknown): Lang {
  return typeof value === "string" && LANGUAGES.some((item) => item.code === value) ? (value as Lang) : "en";
}

const SYSTEM = `Tum ek professional CV writer ho. User ka CV data JSON me milta hai.
Usay behtar banao: strong professional summary (2-3 lines) aur har experience ke liye 3-4 result-focused bullet points (har bullet nayi line par, action verb se shuru).
Use the explicitly selected app language. Keep names, companies, dates, and technical terms unchanged.
Jhoote facts, jhooti companies ya jhooti dates mat banao — sirf jo diya hai usay polish karo.
Sirf JSON return karo is shape me, koi markdown ya extra text nahi:
{"summary":"...","experience":[{"role":"...","company":"...","period":"...","points":"line1\\nline2"}]}`;

export const Route = createFileRoute("/api/cv-polish")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        const user = token ? await userFromRequest(request) : null;
        if (!user) return new Response("Unauthorized", { status: 401 });

        const body = (await request.json().catch(() => null)) as Body | null;
        if (!body?.data || typeof body.data !== "object") return new Response("CV data is required", { status: 400 });
        const prompt = JSON.stringify(body.data);
        // Truncating mid-JSON silently dropped the tail of long CVs.
        if (prompt.length > 12_000) return new Response("CV bohat lamba hai — kuch kam kar ke try karein", { status: 413 });
        const { claimDailyAiSlot } = await import("@/lib/ai-daily-cap.server");
        const slot = await claimDailyAiSlot(user.id, "ai_cv_polish");
        if (!slot.ok) return new Response(slot.message, { status: 429 });

        try {
          const { text } = await generateText({
            model: createAIModel(),
            maxRetries: 0,
            abortSignal: request.signal,
            system: `${SYSTEM}\nSelected language: ${LANGUAGE_NAMES[validLang(body.lang)]}. All generated prose must use this language.`,
            prompt,
          });
          const json = text.match(/\{[\s\S]*\}/)?.[0];
          if (!json) return new Response("AI ne sahi jawab nahi diya", { status: 502 });
          // Never forward raw AI JSON: malformed rows crashed the CV preview.
          let parsed: { summary?: unknown; experience?: unknown };
          try { parsed = JSON.parse(json) as typeof parsed; } catch {
            return new Response("AI ne sahi jawab nahi diya", { status: 502 });
          }
          const str = (v: unknown) => (typeof v === "string" ? v : "");
          const experience = Array.isArray(parsed.experience)
            ? parsed.experience
                .filter((item) => item && typeof item === "object")
                .map((item) => {
                  const row = item as Record<string, unknown>;
                  return { role: str(row["role"]), company: str(row["company"]), period: str(row["period"]), points: str(row["points"]) };
                })
            : [];
          const summary = str(parsed.summary);
          if (!summary && !experience.length) return new Response("AI ne sahi jawab nahi diya", { status: 502 });
          return Response.json({ summary, experience });
        } catch (error) {
          const message = error instanceof Error ? error.message : "AI ruk gaya";
          const credits = /402|Payment Required|credits/i.test(message);
          return new Response(
            credits ? "AI credits khatam hain — thori dair baad try karein." : message,
            { status: 502 },
          );
        }
      },
    },
  },
});
