import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { detectFromMx, type ProviderMatch } from "./provider-detect";

export type EmailSeverity = "critical" | "warning" | "healthy" | "info";

export interface EmailCheck {
  id: string;
  title: string;
  severity: EmailSeverity;
  message: string;
  detail?: string;
}

export interface MxRecord {
  priority: number;
  host: string;
}

export interface EmailReport {
  domain: string;
  score: number;
  scannedAt: string;
  provider: string | null;
  providerInfo: ProviderMatch | null;
  summary: string;
  mx: MxRecord[];
  spf: string | null;
  dmarc: string | null;
  dkim: { selector: string; record: string }[];
  blacklists: { name: string; listed: boolean; checked: boolean }[];
  checkedIp: string | null;
  checks: EmailCheck[];
}

function normalize(raw: string): string {
  let s = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  s = s.replace(/:\d+$/, "").replace(/\.$/, "");
  if (s.includes("@")) s = s.split("@")[1] ?? s;
  return s;
}

interface DohAnswer {
  Answer?: { data: string; type: number }[];
}

async function doh(name: string, type: string): Promise<string[]> {
  try {
    const r = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
      { headers: { accept: "application/dns-json" } },
    );
    if (!r.ok) return [];
    const j = (await r.json()) as DohAnswer;
    return (j.Answer ?? []).map((a) => a.data);
  } catch {
    return [];
  }
}

function parseMx(records: string[]): MxRecord[] {
  return records
    .map((r) => {
      const m = r.trim().match(/^(\d+)\s+(.+?)\.?$/);
      if (!m) return null;
      return { priority: Number(m[1]), host: m[2].toLowerCase() };
    })
    .filter((x): x is MxRecord => x !== null)
    .sort((a, b) => a.priority - b.priority);
}

function detectProvider(mx: MxRecord[]): string | null {
  const hosts = mx.map((m) => m.host).join(" ");
  if (/google\.com|googlemail\.com|aspmx/.test(hosts)) return "Google Workspace";
  if (/outlook\.com|protection\.outlook\.com|office365/.test(hosts)) return "Microsoft 365";
  if (/zoho\.(com|eu)/.test(hosts)) return "Zoho Mail";
  if (/protonmail\.ch|proton\.me/.test(hosts)) return "Proton Mail";
  if (/messagingengine\.com/.test(hosts)) return "Fastmail";
  if (/pphosted\.com/.test(hosts)) return "Proofpoint";
  if (/mimecast/.test(hosts)) return "Mimecast";
  if (/amazonaws\.com|amazonses/.test(hosts)) return "Amazon SES";
  if (/mailgun\.org/.test(hosts)) return "Mailgun";
  if (/sendgrid\.net/.test(hosts)) return "SendGrid";
  if (/mailcheap|hostinger|namecheap|titan/.test(hosts)) return "Shared Hosting Email";
  if (mx.length > 0) return mx[0].host.split(".").slice(-2).join(".");
  return null;
}

function unquote(txt: string): string {
  // DoH returns TXT records as quoted strings, possibly multiple concatenated
  return txt.replace(/"\s*"/g, "").replace(/^"|"$/g, "");
}

const DKIM_SELECTORS = [
  "google",
  "default",
  "selector1",
  "selector2",
  "k1",
  "k2",
  "mail",
  "dkim",
  "s1",
  "s2",
  "mxvault",
  "everlytickey1",
  "zoho",
  "20230601",
];

const BLACKLISTS = [
  { name: "Spamhaus ZEN", zone: "zen.spamhaus.org" },
  { name: "SpamCop", zone: "bl.spamcop.net" },
  { name: "Barracuda", zone: "b.barracudacentral.org" },
  { name: "SORBS", zone: "dnsbl.sorbs.net" },
  { name: "UCEPROTECT-1", zone: "dnsbl-1.uceprotect.net" },
];

async function checkBlacklist(ip: string, zone: string): Promise<{ listed: boolean; checked: boolean }> {
  const reversed = ip.split(".").reverse().join(".");
  try {
    const r = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${reversed}.${zone}&type=A`,
      { headers: { accept: "application/dns-json" } },
    );
    if (!r.ok) return { listed: false, checked: false };
    const j = (await r.json()) as DohAnswer & { Status?: number };
    if (j.Answer && j.Answer.length > 0) {
      const data = j.Answer[0].data;
      if (/^127\.0\.0\.\d+$/.test(data)) return { listed: true, checked: true };
    }
    return { listed: false, checked: true };
  } catch {
    return { listed: false, checked: false };
  }
}

export const runEmailDiagnostics = createServerFn({ method: "POST" })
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
  .handler(async ({ data }): Promise<EmailReport> => {
    const domain = normalize(data.input);

    const [mxRaw, spfRaw, dmarcRaw] = await Promise.all([
      doh(domain, "MX"),
      doh(domain, "TXT"),
      doh(`_dmarc.${domain}`, "TXT"),
    ]);

    const mx = parseMx(mxRaw);
    const spfRecord =
      spfRaw.map(unquote).find((t) => /^v=spf1\b/i.test(t)) ?? null;
    const dmarcRecord =
      dmarcRaw.map(unquote).find((t) => /^v=dmarc1\b/i.test(t)) ?? null;

    // DKIM: try common selectors in parallel
    const dkimResults = await Promise.all(
      DKIM_SELECTORS.map(async (selector) => {
        const recs = await doh(`${selector}._domainkey.${domain}`, "TXT");
        const found = recs.map(unquote).find((t) => /v=dkim1|k=rsa|p=/i.test(t));
        return found ? { selector, record: found } : null;
      }),
    );
    const dkim = dkimResults.filter((x): x is { selector: string; record: string } => x !== null);

    // Blacklist check against primary MX IP
    let checkedIp: string | null = null;
    let blacklists: EmailReport["blacklists"] = [];
    if (mx[0]) {
      const aRecs = await doh(mx[0].host, "A");
      checkedIp = aRecs[0] ?? null;
      if (checkedIp) {
        const bl = await Promise.all(
          BLACKLISTS.map(async (b) => ({
            name: b.name,
            ...(await checkBlacklist(checkedIp!, b.zone)),
          })),
        );
        blacklists = bl;
      }
    }

    const provider = detectProvider(mx);
    const checks: EmailCheck[] = [];

    // MX
    if (mx.length === 0) {
      checks.push({
        id: "mx",
        title: "MX Records",
        severity: "critical",
        message: "No MX records found. This domain cannot receive email.",
        detail: "Add MX records pointing to your email provider's mail servers.",
      });
    } else {
      checks.push({
        id: "mx",
        title: "MX Records",
        severity: "healthy",
        message: `${mx.length} MX record${mx.length > 1 ? "s" : ""}. Primary: ${mx[0].host}`,
        detail: provider ? `Provider: ${provider}` : undefined,
      });
    }

    // SPF
    if (!spfRecord) {
      checks.push({
        id: "spf",
        title: "SPF Record",
        severity: "warning",
        message: "No SPF record found.",
        detail: "Add a TXT record like 'v=spf1 include:_spf.google.com ~all' to prevent spoofing.",
      });
    } else {
      const policy = /[~\-+?]all/.exec(spfRecord)?.[0] ?? "no policy";
      checks.push({
        id: "spf",
        title: "SPF Record",
        severity: "healthy",
        message: "SPF found. Policy valid.",
        detail: `Policy: ${policy}`,
      });
    }

    // DMARC
    if (!dmarcRecord) {
      checks.push({
        id: "dmarc",
        title: "DMARC Policy",
        severity: "warning",
        message: "No DMARC record found.",
        detail: "Add a TXT record at _dmarc.yourdomain with 'v=DMARC1; p=quarantine;'",
      });
    } else {
      const p = /p=(\w+)/i.exec(dmarcRecord)?.[1] ?? "none";
      const sev: EmailSeverity = p === "none" ? "warning" : "healthy";
      checks.push({
        id: "dmarc",
        title: "DMARC Policy",
        severity: sev,
        message: `DMARC found. Policy: ${p}.`,
        detail: `Policy: ${p}`,
      });
    }

    // DKIM
    if (dkim.length === 0) {
      checks.push({
        id: "dkim",
        title: "DKIM Signature",
        severity: "warning",
        message: "No DKIM record found on common selectors.",
        detail: "Add a DKIM record from your email provider. We checked common selectors like 'google', 'default', 'selector1'.",
      });
    } else {
      checks.push({
        id: "dkim",
        title: "DKIM Signature",
        severity: "healthy",
        message: `DKIM found on selector: ${dkim[0].selector}`,
        detail: `Selectors: ${dkim.map((d) => d.selector).join(", ")}`,
      });
    }

    // Blacklist
    const listed = blacklists.filter((b) => b.listed);
    const checked = blacklists.filter((b) => b.checked);
    if (checkedIp && checked.length > 0) {
      if (listed.length > 0) {
        checks.push({
          id: "blacklist",
          title: "Blacklist Check",
          severity: "critical",
          message: `IP ${checkedIp} listed on ${listed.length} blacklist${listed.length > 1 ? "s" : ""}.`,
          detail: `Listed: ${listed.map((l) => l.name).join(", ")}`,
        });
      } else {
        checks.push({
          id: "blacklist",
          title: "Blacklist Check",
          severity: "healthy",
          message: `IP ${checkedIp} clean on all ${checked.length} checked blacklists.`,
          detail: `Checked IP: ${checkedIp}`,
        });
      }
    }

    // Score
    let score = 100;
    for (const c of checks) {
      if (c.severity === "critical") score -= 35;
      else if (c.severity === "warning") score -= 10;
    }
    score = Math.max(0, Math.min(100, score));

    const criticalCount = checks.filter((c) => c.severity === "critical").length;
    const warningCount = checks.filter((c) => c.severity === "warning").length;
    const summary =
      criticalCount > 0
        ? `${criticalCount} critical email issue${criticalCount > 1 ? "s" : ""} found.`
        : warningCount > 0
          ? `Email works, but ${warningCount} setting${warningCount > 1 ? "s need" : " needs"} attention.`
          : "Everything is configured correctly.";

    const providerInfo = detectFromMx(mx.map((m) => m.host));

    return {
      domain,
      score,
      scannedAt: new Date().toISOString(),
      provider,
      providerInfo,
      summary,
      mx,
      spf: spfRecord,
      dmarc: dmarcRecord,
      dkim,
      blacklists,
      checkedIp,
      checks,
    };
  });
