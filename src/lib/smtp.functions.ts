import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export interface SmtpReport {
  domain: string;
  mxHost: string | null;
  port: number;
  connected: boolean;
  banner: string | null;
  ehloResponse: string | null;
  supportsStartTls: boolean;
  supportsAuth: boolean;
  authMethods: string[];
  error: string | null;
  scannedAt: string;
  summary: string;
  severity: "healthy" | "warning" | "critical";
}

function normalize(raw: string): string {
  let s = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  s = s.replace(/:\d+$/, "").replace(/\.$/, "");
  if (s.includes("@")) s = s.split("@")[1] ?? s;
  return s;
}

async function doh(name: string, type: string): Promise<string[]> {
  try {
    const r = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
      { headers: { accept: "application/dns-json" } },
    );
    if (!r.ok) return [];
    const j = (await r.json()) as { Answer?: { data: string }[] };
    return (j.Answer ?? []).map((a) => a.data);
  } catch {
    return [];
  }
}

async function getPrimaryMx(domain: string): Promise<string | null> {
  const recs = await doh(domain, "MX");
  const parsed = recs
    .map((r) => {
      const m = r.trim().match(/^(\d+)\s+(.+?)\.?$/);
      return m ? { p: Number(m[1]), h: m[2].toLowerCase() } : null;
    })
    .filter((x): x is { p: number; h: string } => x !== null)
    .sort((a, b) => a.p - b.p);
  return parsed[0]?.h ?? null;
}

interface CfSocket {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  close(): Promise<void>;
}

async function readUntilTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs: number,
): Promise<string> {
  const decoder = new TextDecoder();
  let result = "";
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const remaining = Math.max(50, deadline - Date.now());
    const timer = new Promise<{ done: true; value?: undefined }>((resolve) =>
      setTimeout(() => resolve({ done: true }), remaining),
    );
    const race = await Promise.race([reader.read(), timer]);
    if (!race || race.done) break;
    if (race.value) {
      result += decoder.decode(race.value, { stream: true });
      // SMTP responses end with "XYZ \r\n" (space after code = final line)
      if (/\r?\n\d{3} [^\r\n]*\r?\n?$/.test(result) || /\r\n\d{3} /.test(result)) {
        // give a small grace period for trailing chunks
        const grace = await Promise.race([
          reader.read(),
          new Promise<{ done: true; value?: undefined }>((r) => setTimeout(() => r({ done: true }), 60)),
        ]);
        if (grace && !grace.done && grace.value) {
          result += decoder.decode(grace.value, { stream: true });
        }
        break;
      }
    }
  }
  return result;
}

export const runSmtpTest = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      input: z
        .string()
        .trim()
        .min(3)
        .max(253)
        .regex(/^[a-zA-Z0-9.\-:/_@]+$/, "Invalid characters"),
    }),
  )
  .handler(async ({ data }): Promise<SmtpReport> => {
    const domain = normalize(data.input);
    const scannedAt = new Date().toISOString();
    const mxHost = await getPrimaryMx(domain);
    const port = 25;

    if (!mxHost) {
      return {
        domain,
        mxHost: null,
        port,
        connected: false,
        banner: null,
        ehloResponse: null,
        supportsStartTls: false,
        supportsAuth: false,
        authMethods: [],
        error: "No MX records found for this domain.",
        scannedAt,
        summary: "Cannot test SMTP — domain has no mail server configured.",
        severity: "critical",
      };
    }

    let socket: CfSocket | null = null;
    try {
      // @ts-expect-error - cloudflare:sockets is a workerd runtime module
      const sockets = (await import("cloudflare:sockets")) as {
        connect: (addr: string | { hostname: string; port: number }) => CfSocket;
      };
      socket = sockets.connect({ hostname: mxHost, port });
      const reader = socket.readable.getReader();
      const writer = socket.writable.getWriter();
      const encoder = new TextEncoder();

      const banner = (await readUntilTimeout(reader, 5000)).trim();
      if (!banner) throw new Error("No banner received from SMTP server");

      await writer.write(encoder.encode("EHLO sitediag.test\r\n"));
      const ehlo = (await readUntilTimeout(reader, 5000)).trim();

      await writer.write(encoder.encode("QUIT\r\n"));
      try {
        await readUntilTimeout(reader, 1000);
      } catch {
        /* ignore */
      }

      try {
        await writer.close();
      } catch {
        /* ignore */
      }
      try {
        reader.releaseLock();
      } catch {
        /* ignore */
      }

      const supportsStartTls = /\bSTARTTLS\b/i.test(ehlo);
      const authLine = ehlo.split(/\r?\n/).find((l) => /AUTH\b/i.test(l)) ?? "";
      const authMethods = authLine
        .replace(/^\d{3}[-\s]/, "")
        .replace(/^AUTH\s+/i, "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const supportsAuth = authMethods.length > 0;

      const severity: SmtpReport["severity"] = supportsStartTls ? "healthy" : "warning";
      const summary = supportsStartTls
        ? `Connected to ${mxHost} on port ${port}. STARTTLS supported.`
        : `Connected to ${mxHost} on port ${port}, but STARTTLS is not advertised.`;

      return {
        domain,
        mxHost,
        port,
        connected: true,
        banner,
        ehloResponse: ehlo,
        supportsStartTls,
        supportsAuth,
        authMethods,
        error: null,
        scannedAt,
        summary,
        severity,
      };
    } catch (err) {
      return {
        domain,
        mxHost,
        port,
        connected: false,
        banner: null,
        ehloResponse: null,
        supportsStartTls: false,
        supportsAuth: false,
        authMethods: [],
        error: err instanceof Error ? err.message : "Connection failed",
        scannedAt,
        summary: `Could not connect to ${mxHost}:${port}. The server may be blocking outbound connections or the MX is unreachable.`,
        severity: "critical",
      };
    } finally {
      if (socket) {
        try {
          await socket.close();
        } catch {
          /* ignore */
        }
      }
    }
  });
