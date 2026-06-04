import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { detectFromHeaders, detectFromNs, type ProviderMatch } from "./provider-detect";

export type Severity = "critical" | "warning" | "healthy" | "info";

export interface DiagnosticIssue {
  id: string;
  title: string;
  severity: Severity;
  explanation: string;
  recommendation: string;
  technical?: string;
}

export interface DiagnosticReport {
  domain: string;
  url: string;
  score: number; // 0-100
  scannedAt: string;
  summary: string;
  issues: DiagnosticIssue[];
  providers: { dns: ProviderMatch | null; hosting: ProviderMatch | null };
  technical: {
    dns: { a: string[]; aaaa: string[]; ns: string[]; cname: string[] };
    rdap: { registrar?: string; expiration?: string; status?: string[] } | null;
    http: {
      finalUrl: string;
      status: number | null;
      responseTimeMs: number | null;
      redirectChain: { url: string; status: number }[];
      server?: string | null;
      poweredBy?: string | null;
      wordpress: boolean;
    } | null;
    ssl: { valid: boolean; protocol?: string; note?: string };
  };
}

function normalizeInput(raw: string): { domain: string; url: string } {
  let s = raw.trim().toLowerCase();
  s = s.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  // strip trailing dot, port
  s = s.replace(/:\d+$/, "").replace(/\.$/, "");
  const domain = s;
  const url = `https://${domain}`;
  return { domain, url };
}

async function dohQuery(name: string, type: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
      { headers: { accept: "application/dns-json" } },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { Answer?: { data: string; type: number }[] };
    return (json.Answer ?? []).map((a) => a.data.replace(/^"|"$/g, "").replace(/\.$/, ""));
  } catch {
    return [];
  }
}

async function rdapLookup(domain: string) {
  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: { accept: "application/rdap+json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      entities?: { roles?: string[]; vcardArray?: unknown[] }[];
      events?: { eventAction: string; eventDate: string }[];
      status?: string[];
    };
    const expirationEvent = json.events?.find(
      (e) => e.eventAction === "expiration" || e.eventAction === "registrar expiration",
    );
    const registrarEntity = json.entities?.find((e) => e.roles?.includes("registrar"));
    let registrar: string | undefined;
    const vcard = registrarEntity?.vcardArray?.[1] as unknown[] | undefined;
    if (Array.isArray(vcard)) {
      for (const item of vcard) {
        if (Array.isArray(item) && item[0] === "fn") {
          registrar = String(item[3]);
          break;
        }
      }
    }
    return {
      registrar,
      expiration: expirationEvent?.eventDate,
      status: json.status,
    };
  } catch {
    return null;
  }
}

async function probeHttp(url: string) {
  const start = Date.now();
  const chain: { url: string; status: number }[] = [];
  let current = url;
  let finalRes: Response | null = null;
  let status: number | null = null;
  try {
    for (let i = 0; i < 6; i++) {
      const res = await fetch(current, {
        redirect: "manual",
        headers: { "user-agent": "SiteDiag/1.0 (+diagnostics)" },
      });
      chain.push({ url: current, status: res.status });
      status = res.status;
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) break;
        current = new URL(loc, current).toString();
        continue;
      }
      finalRes = res;
      break;
    }
    const responseTimeMs = Date.now() - start;
    let wordpress = false;
    let server: string | null = null;
    let poweredBy: string | null = null;
    if (finalRes) {
      server = finalRes.headers.get("server");
      poweredBy = finalRes.headers.get("x-powered-by");
      try {
        const text = (await finalRes.text()).slice(0, 50000);
        wordpress =
          /wp-content|wp-includes|<meta name="generator" content="WordPress/i.test(text);
      } catch {
        /* ignore */
      }
    }
    return {
      finalUrl: current,
      status,
      responseTimeMs,
      redirectChain: chain,
      server,
      poweredBy,
      wordpress,
      error: null as string | null,
    };
  } catch (err) {
    return {
      finalUrl: current,
      status,
      responseTimeMs: Date.now() - start,
      redirectChain: chain,
      server: null,
      poweredBy: null,
      wordpress: false,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

export const runDiagnostics = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      input: z
        .string()
        .trim()
        .min(3, "Please enter a domain")
        .max(253, "Domain too long")
        .regex(/^[a-zA-Z0-9.\-:/_]+$/, "Invalid characters in domain"),
    }),
  )
  .handler(async ({ data }): Promise<DiagnosticReport> => {
    const { domain, url } = normalizeInput(data.input);

    const [a, aaaa, ns, cname, rdap] = await Promise.all([
      dohQuery(domain, "A"),
      dohQuery(domain, "AAAA"),
      dohQuery(domain, "NS"),
      dohQuery(domain, "CNAME"),
      rdapLookup(domain),
    ]);

    const hasDns = a.length > 0 || aaaa.length > 0 || cname.length > 0;
    const http = hasDns ? await probeHttp(url) : null;

    const issues: DiagnosticIssue[] = [];

    // Nameservers
    if (ns.length === 0) {
      issues.push({
        id: "ns-missing",
        title: "No nameservers found",
        severity: "critical",
        explanation:
          "Your domain has no nameservers configured. Without nameservers, no one on the internet can find your website or email.",
        recommendation:
          "Log in to your domain registrar and set nameservers — usually provided by your web host (e.g. ns1.yourhost.com).",
      });
    }

    // DNS resolution
    if (!hasDns) {
      issues.push({
        id: "dns-unresolved",
        title: "DNS records not resolving",
        severity: "critical",
        explanation:
          "The domain is not pointing to any active server. Browsers cannot find your website because no IP address is associated with it.",
        recommendation:
          "Add an A record pointing to your hosting server's IP address, or update nameservers to those provided by your host.",
        technical: `A: ${a.join(", ") || "none"} · AAAA: ${aaaa.join(", ") || "none"} · CNAME: ${cname.join(", ") || "none"}`,
      });
    } else {
      issues.push({
        id: "dns-ok",
        title: "DNS is resolving correctly",
        severity: "healthy",
        explanation: "Your domain points to a server and can be found on the internet.",
        recommendation: "No action needed.",
        technical: `Resolved to ${[...a, ...aaaa].join(", ")}`,
      });
    }

    // Expiration
    if (rdap?.expiration) {
      const exp = new Date(rdap.expiration);
      const days = Math.round((exp.getTime() - Date.now()) / 86400000);
      if (days < 0) {
        issues.push({
          id: "domain-expired",
          title: "Domain has expired",
          severity: "critical",
          explanation: `Your domain expired ${Math.abs(days)} days ago. Expired domains stop working entirely and may be auctioned off.`,
          recommendation: "Renew your domain immediately through your registrar.",
        });
      } else if (days < 30) {
        issues.push({
          id: "domain-expiring",
          title: `Domain expires in ${days} days`,
          severity: "warning",
          explanation:
            "Your domain registration is expiring soon. If not renewed, your website and email will stop working.",
          recommendation: "Renew your domain or enable auto-renew with your registrar.",
        });
      }
    }

    if (rdap?.status?.some((s) => /hold|suspended|locked-by-registrar/i.test(s))) {
      issues.push({
        id: "registry-hold",
        title: "Domain has a registry hold",
        severity: "critical",
        explanation:
          "Your registrar or registry has placed a hold on this domain, which prevents it from working.",
        recommendation:
          "Contact your domain registrar — this is often due to unpaid invoices or unverified contact details.",
        technical: rdap.status.join(", "),
      });
    }

    // HTTP
    if (http) {
      if (http.error || http.status === null) {
        issues.push({
          id: "http-unreachable",
          title: "Website is unreachable",
          severity: "critical",
          explanation:
            "DNS resolves, but no web server is responding. The server may be offline, blocking requests, or misconfigured.",
          recommendation:
            "Check that your hosting server is running and that port 443 (HTTPS) is open. Contact your host if it persists.",
          technical: http.error ?? "No HTTP response",
        });
      } else if (http.status >= 500) {
        issues.push({
          id: "http-5xx",
          title: `Server error (HTTP ${http.status})`,
          severity: "critical",
          explanation:
            "The web server is responding but crashing while processing requests. This is usually an application or PHP error.",
          recommendation:
            "Check your hosting error logs, recently installed plugins, or contact your hosting support.",
        });
      } else if (http.status === 403) {
        issues.push({
          id: "http-403",
          title: "Access forbidden (HTTP 403)",
          severity: "critical",
          explanation:
            "The server refuses to serve your site. Common causes: hosting suspension, file permissions, or a firewall rule.",
          recommendation:
            "Check with your hosting provider whether your account is suspended, and verify file permissions (typically 644 for files, 755 for folders).",
        });
      } else if (http.status === 404) {
        issues.push({
          id: "http-404",
          title: "Page not found (HTTP 404)",
          severity: "warning",
          explanation: "The server responded, but no homepage was found at the root URL.",
          recommendation:
            "Make sure your website files are uploaded to the correct directory (often public_html or htdocs).",
        });
      } else if (http.status >= 200 && http.status < 400) {
        issues.push({
          id: "http-ok",
          title: `Website is online (HTTP ${http.status})`,
          severity: "healthy",
          explanation: "Your web server is responding successfully to requests.",
          recommendation: "No action needed.",
        });
      }

      // SSL
      if (http.finalUrl.startsWith("https://") && http.status && http.status < 500) {
        issues.push({
          id: "ssl-ok",
          title: "SSL certificate is valid",
          severity: "healthy",
          explanation: "Your site loads over HTTPS with a trusted certificate.",
          recommendation: "No action needed.",
        });
      } else if (!http.finalUrl.startsWith("https://")) {
        issues.push({
          id: "ssl-missing",
          title: "No working SSL certificate",
          severity: "warning",
          explanation:
            "Your site does not load over HTTPS. Modern browsers will warn visitors that the site is insecure.",
          recommendation:
            "Install a free Let's Encrypt SSL certificate from your hosting control panel (cPanel, Plesk, or similar).",
        });
      }

      // Response time
      if (http.responseTimeMs && http.responseTimeMs > 3000) {
        issues.push({
          id: "slow-response",
          title: `Slow server response (${http.responseTimeMs}ms)`,
          severity: "warning",
          explanation:
            "Your server takes more than 3 seconds to respond. Visitors are likely to leave before the page loads.",
          recommendation:
            "Enable caching, upgrade your hosting plan, or check for slow plugins/database queries.",
        });
      }

      // Suspension indicator
      if (
        http.status === 200 &&
        /account suspended|this account has been suspended|site temporarily unavailable/i.test(
          http.server ?? "",
        )
      ) {
        issues.push({
          id: "hosting-suspended",
          title: "Hosting account may be suspended",
          severity: "critical",
          explanation:
            "The page returned matches a typical hosting suspension notice.",
          recommendation:
            "Contact your hosting provider to resolve billing, overage, or terms-of-service issues.",
        });
      }
    }

    // Score: start 100, deduct per issue
    let score = 100;
    for (const i of issues) {
      if (i.severity === "critical") score -= 35;
      else if (i.severity === "warning") score -= 12;
    }
    score = Math.max(0, Math.min(100, score));

    const criticalCount = issues.filter((i) => i.severity === "critical").length;
    const warningCount = issues.filter((i) => i.severity === "warning").length;
    const summary =
      criticalCount > 0
        ? `${criticalCount} critical issue${criticalCount > 1 ? "s" : ""} preventing your site from working properly.`
        : warningCount > 0
          ? `Your site is online with ${warningCount} thing${warningCount > 1 ? "s" : ""} worth fixing.`
          : "Everything looks healthy. Your site is online and reachable.";

    const providers = {
      dns: detectFromNs(ns),
      hosting: detectFromHeaders(http?.server ?? null, http?.poweredBy ?? null),
    };

    return {
      domain,
      url,
      score,
      scannedAt: new Date().toISOString(),
      summary,
      issues,
      providers,
      technical: {
        dns: { a, aaaa, ns, cname },
        rdap,
        http,
        ssl: {
          valid: !!http && http.finalUrl.startsWith("https://") && (http.status ?? 0) < 500,
          note: http?.finalUrl.startsWith("https://")
            ? "HTTPS handshake succeeded"
            : "No HTTPS response",
        },
      },
    };
  });
