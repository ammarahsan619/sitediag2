import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import * as net from "net";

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

function smtpConnect(host: string, port: number): Promise<{ banner: string; ehlo: string }> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port, timeout: 8000 });
    let buffer = "";
    let stage: "banner" | "ehlo" | "quit" = "banner";
    let banner = "";
    let ehlo = "";

    const timeout = setTimeout(() => {
      socket.destroy();
      reject(new Error("SMTP connection timed out"));
    }, 10000);

    socket.on("data", (chunk) => {
      buffer += chunk.toString();

      const isComplete = /\r?\n\d{3} [^\r\n]*\r?\n?$/.test(buffer) || /\r\n\d{3} /.test(buffer);
      if (!isComplete && buffer.split("\n").length < 2) return;

      if (stage === "banner") {
        banner = buffer.trim();
        buffer = "";
        stage = "ehlo";
        socket.write("EHLO sitediag.test\r\n");
      } else if (stage === "ehlo") {
        ehlo = buffer.trim();
        buffer = "";
        stage = "quit";
        socket.write("QUIT\r\n");
      } else if (stage === "quit") {
        clearTimeout(timeout);
        socket.destroy();
        resolve({ banner, ehlo });
      }
    });

    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error("SMTP connection timed out"));
    });

    socket.on("error", (err) => {
      clearTimeout(timeout);
      reject(err);
    });

    socket.on("close", () => {
      clearTimeout(timeout);
      if (stage !== "quit") {
        if (banner && ehlo) resolve({ banner, ehlo });
        else reject(new Error("Connection closed before SMTP handshake completed"));
      }
    });
  });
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

    try {
      const { banner, ehlo } = await smtpConnect(mxHost, port);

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
    }
  });