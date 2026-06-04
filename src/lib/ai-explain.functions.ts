import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Lovable AI Gateway — model is free during promo.
const MODEL = "google/gemini-2.5-flash";
const ENDPOINT = "https://ai.gateway.lovable.dev/v1/chat/completions";

export interface ExplainResult {
  explanation: string;
  steps: string[];
}

const SYSTEM = `You are a senior website-operations engineer helping a non-technical site owner.
You will receive a single diagnostic problem (e.g. "missing SPF record on example.com, hosted on Cloudflare with Google Workspace email").
Reply in plain English. Avoid jargon. If a term is unavoidable (e.g. "SPF"), define it in one short sentence.
Output STRICT JSON with two keys:
  "explanation": one short paragraph (2-4 sentences) explaining what the problem means and why it matters.
  "steps": an array of 3-6 concrete fix steps, each a single sentence starting with a verb. Reference the user's actual provider when known.
Never include code fences, never include keys other than the two above.`;

export const explainIssue = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      domain: z.string().min(3).max(253),
      issueTitle: z.string().min(2).max(200),
      issueDetail: z.string().max(800).optional(),
      hostingProvider: z.string().max(80).optional(),
      emailProvider: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data }): Promise<ExplainResult> => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) {
      throw new Error("AI explanations are not configured.");
    }

    const userMsg = [
      `Domain: ${data.domain}`,
      `Problem: ${data.issueTitle}`,
      data.issueDetail ? `Detail: ${data.issueDetail}` : null,
      data.hostingProvider ? `Hosting/DNS: ${data.hostingProvider}` : null,
      data.emailProvider ? `Email provider: ${data.emailProvider}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: userMsg },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (res.status === 429) {
      throw new Error("AI is busy right now. Please try again in a moment.");
    }
    if (res.status === 402) {
      throw new Error("AI credits exhausted. Please add credits in Settings.");
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`AI request failed (${res.status}): ${txt.slice(0, 200)}`);
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = json.choices?.[0]?.message?.content ?? "{}";
    try {
      const parsed = JSON.parse(content) as Partial<ExplainResult>;
      return {
        explanation: String(parsed.explanation ?? "").trim() || "No explanation returned.",
        steps: Array.isArray(parsed.steps)
          ? parsed.steps.map((s) => String(s)).filter(Boolean).slice(0, 8)
          : [],
      };
    } catch {
      return { explanation: content.slice(0, 600), steps: [] };
    }
  });
