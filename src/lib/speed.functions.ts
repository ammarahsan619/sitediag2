import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { gradeFromMs, type SpeedGrade } from "./speed-grade";

export interface SpeedReport {
  url: string;
  domain: string;
  samples: { ttfbMs: number; totalMs: number; bytes: number; status: number }[];
  averageTtfbMs: number;
  averageTotalMs: number;
  rating: "fast" | "ok" | "slow" | "very-slow";
  grade: SpeedGrade;
  gradeLabel: string;
  gradeContext: string;
  summary: string;
  scannedAt: string;
  contentBytes: number;
  contentType: string | null;
}

function normalize(raw: string): { domain: string; url: string } {
  let s = raw.trim().toLowerCase();
  const hadScheme = /^https?:\/\//.test(s);
  s = s.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/:\d+$/, "").replace(/\.$/, "");
  const url = hadScheme ? `https://${s}` : `https://${s}`;
  return { domain: s, url };
}

async function timedFetch(url: string) {
  const start = Date.now();
  const res = await fetch(url, {
    headers: { "user-agent": "SiteDiag-Speed/1.0", "cache-control": "no-cache" },
    redirect: "follow",
  });
  const ttfbMs = Date.now() - start;
  const buf = await res.arrayBuffer();
  const totalMs = Date.now() - start;
  return {
    ttfbMs,
    totalMs,
    bytes: buf.byteLength,
    status: res.status,
    contentType: res.headers.get("content-type"),
  };
}

export const runSpeedTest = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      input: z
        .string()
        .trim()
        .min(3)
        .max(253)
        .regex(/^[a-zA-Z0-9.\-:/_]+$/, "Invalid characters"),
    }),
  )
  .handler(async ({ data }): Promise<SpeedReport> => {
    const { domain, url } = normalize(data.input);
    const samples: SpeedReport["samples"] = [];
    let contentType: string | null = null;

    for (let i = 0; i < 3; i++) {
      try {
        const r = await timedFetch(url);
        samples.push({ ttfbMs: r.ttfbMs, totalMs: r.totalMs, bytes: r.bytes, status: r.status });
        contentType = r.contentType;
      } catch {
        samples.push({ ttfbMs: 0, totalMs: 0, bytes: 0, status: 0 });
      }
    }

    const valid = samples.filter((s) => s.status > 0);
    const avgTtfb = valid.length
      ? Math.round(valid.reduce((a, b) => a + b.ttfbMs, 0) / valid.length)
      : 0;
    const avgTotal = valid.length
      ? Math.round(valid.reduce((a, b) => a + b.totalMs, 0) / valid.length)
      : 0;
    const bytes = valid[0]?.bytes ?? 0;

    let rating: SpeedReport["rating"] = "fast";
    if (avgTotal === 0) rating = "very-slow";
    else if (avgTotal < 800) rating = "fast";
    else if (avgTotal < 2000) rating = "ok";
    else if (avgTotal < 5000) rating = "slow";
    else rating = "very-slow";

    const summary =
      rating === "fast"
        ? "Your site responds quickly."
        : rating === "ok"
          ? "Acceptable speed, room to improve."
          : rating === "slow"
            ? "Visitors will notice slowness."
            : "The site is too slow or unreachable.";

    const g = gradeFromMs(avgTotal);
    return {
      url,
      domain,
      samples,
      averageTtfbMs: avgTtfb,
      averageTotalMs: avgTotal,
      rating,
      grade: g.grade,
      gradeLabel: g.label,
      gradeContext: g.context,
      summary,
      scannedAt: new Date().toISOString(),
      contentBytes: bytes,
      contentType,
    };
  });
