import type { EmailReport } from "@/lib/email-diagnostics.functions";
import { CheckCircle2, Mail, ShieldAlert, XCircle } from "lucide-react";

interface TrackerCheck {
  label: string;
  ok: boolean;
  detail: string;
  weight: number; // contribution to deliverability
}

function buildChecks(report: EmailReport): TrackerCheck[] {
  const mxOk = report.mx.length > 0;
  const spfOk = !!report.spf && /[~\-]all/.test(report.spf);
  const dmarcPolicy = report.dmarc ? /p=(\w+)/i.exec(report.dmarc)?.[1]?.toLowerCase() : null;
  const dmarcOk = dmarcPolicy === "quarantine" || dmarcPolicy === "reject";
  const dkimOk = report.dkim.length > 0;
  const blacklistChecked = report.blacklists.filter((b) => b.checked);
  const blacklistListed = report.blacklists.filter((b) => b.listed);
  const blacklistOk = blacklistChecked.length > 0 && blacklistListed.length === 0;

  return [
    {
      label: "Mail server (MX) reachable",
      ok: mxOk,
      weight: 25,
      detail: mxOk
        ? `${report.mx.length} MX record${report.mx.length > 1 ? "s" : ""} found.`
        : "No MX records — your domain cannot receive email.",
    },
    {
      label: "SPF record present & strict",
      ok: spfOk,
      weight: 20,
      detail: report.spf
        ? spfOk
          ? "SPF found with a strict policy."
          : "SPF exists but uses a soft fail (+all/?all). Tighten to ~all or -all."
        : "Missing SPF — receivers can't verify what's allowed to send for you.",
    },
    {
      label: "DKIM signing key published",
      ok: dkimOk,
      weight: 20,
      detail: dkimOk
        ? `DKIM key on selector "${report.dkim[0]?.selector}".`
        : "No DKIM record on common selectors — mail can't be cryptographically signed.",
    },
    {
      label: "DMARC policy enforced",
      ok: dmarcOk,
      weight: 20,
      detail: dmarcPolicy
        ? dmarcOk
          ? `DMARC policy is "${dmarcPolicy}" — enforced.`
          : `DMARC policy is "${dmarcPolicy}" — monitoring only, not enforcing. Set to quarantine or reject.`
        : "Missing DMARC — without it, spoofing is much easier and inbox placement suffers.",
    },
    {
      label: "Mail IP not on blacklists",
      ok: blacklistOk,
      weight: 15,
      detail: blacklistChecked.length === 0
        ? "No mail server IP to check."
        : blacklistOk
          ? `IP ${report.checkedIp} is clean on ${blacklistChecked.length} blacklists.`
          : `Listed on: ${blacklistListed.map((b) => b.name).join(", ")}.`,
    },
  ];
}

function scoreOf(checks: TrackerCheck[]) {
  const total = checks.reduce((a, c) => a + c.weight, 0);
  const earned = checks.reduce((a, c) => a + (c.ok ? c.weight : 0), 0);
  return Math.round((earned / total) * 100);
}

function verdict(score: number) {
  if (score >= 90) return { label: "Likely to reach the inbox", tone: "good" as const };
  if (score >= 70) return { label: "Some emails may land in spam", tone: "warn" as const };
  if (score >= 40) return { label: "Many emails will land in spam", tone: "warn" as const };
  return { label: "Email is likely to fail or be rejected", tone: "bad" as const };
}

export function EmailDeliveryTracker({ report }: { report: EmailReport }) {
  const checks = buildChecks(report);
  const score = scoreOf(checks);
  const v = verdict(score);
  const tone =
    v.tone === "good"
      ? "from-success/30 to-success/5 text-success border-success/40"
      : v.tone === "warn"
        ? "from-warning/30 to-warning/5 text-warning border-warning/40"
        : "from-destructive/30 to-destructive/5 text-destructive border-destructive/40";

  const fails = checks.filter((c) => !c.ok);
  const fixes = fails.slice(0, 3);

  return (
    <div className="space-y-4">
      <div className={`glass rounded-2xl border bg-gradient-to-br p-6 ${tone}`}>
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-background/40">
            <Mail className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-semibold uppercase tracking-widest opacity-80">
              Email deliverability
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              <div className="font-display text-4xl font-bold">{score}</div>
              <div className="font-display text-xl font-bold">/ 100</div>
            </div>
            <div className="mt-1 font-semibold">{v.label}</div>
          </div>
        </div>
      </div>

      <div className="glass rounded-xl p-5">
        <div className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Deliverability checklist
        </div>
        <ul className="space-y-2">
          {checks.map((c) => (
            <li key={c.label} className="flex items-start gap-3">
              {c.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{c.label}</div>
                <div className="text-xs text-muted-foreground">{c.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {fixes.length > 0 && (
        <div className="glass rounded-xl p-5">
          <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-primary">
            <ShieldAlert className="h-3.5 w-3.5" /> Top fixes to improve deliverability
          </div>
          <ol className="space-y-2">
            {fixes.map((f, i) => (
              <li key={f.label} className="flex gap-3 text-sm">
                <span className="font-display text-lg font-bold text-primary">{i + 1}.</span>
                <span>
                  <strong>{f.label}.</strong>{" "}
                  <span className="text-muted-foreground">{f.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
