import type { DiagnosticIssue, DiagnosticReport, Severity } from "@/lib/diagnostics.functions";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Globe,
  Server,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { ProviderCard } from "./ProviderCard";
import { CopyButton } from "./CopyButton";
import { ExplainButton } from "./ExplainButton";

const sevConfig: Record<
  Severity,
  { label: string; className: string; Icon: typeof CheckCircle2 }
> = {
  critical: {
    label: "Critical",
    className: "bg-destructive/15 text-destructive border-destructive/30",
    Icon: XCircle,
  },
  warning: {
    label: "Warning",
    className: "bg-warning/15 text-warning border-warning/30",
    Icon: AlertTriangle,
  },
  healthy: {
    label: "Healthy",
    className: "bg-success/15 text-success border-success/30",
    Icon: CheckCircle2,
  },
  info: {
    label: "Info",
    className: "bg-muted text-muted-foreground border-border",
    Icon: Globe,
  },
};

function ScoreRing({ score }: { score: number }) {
  const color =
    score >= 80 ? "text-success" : score >= 50 ? "text-warning" : "text-destructive";
  const r = 52;
  const c = 2 * Math.PI * r;
  const offset = c - (score / 100) * c;
  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 120 120" className="-rotate-90 h-full w-full">
        <circle cx="60" cy="60" r={r} className="stroke-border" strokeWidth="10" fill="none" />
        <circle
          cx="60"
          cy="60"
          r={r}
          className={color}
          stroke="currentColor"
          strokeWidth="10"
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1s ease-out" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className={`font-display text-3xl font-bold ${color}`}>{score}</div>
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
          Score
        </div>
      </div>
    </div>
  );
}

function IssueCard({
  issue,
  domain,
  hostingProvider,
}: {
  issue: DiagnosticIssue;
  domain: string;
  hostingProvider?: string;
}) {
  const cfg = sevConfig[issue.severity];
  const Icon = cfg.Icon;
  return (
    <div className="glass rounded-xl p-5 transition hover:border-primary/40">
      <div className="flex items-start gap-4">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${cfg.className}`}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-foreground">{issue.title}</h3>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${cfg.className}`}
            >
              {cfg.label}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{issue.explanation}</p>
          {issue.severity !== "healthy" && (
            <div className="mt-3 rounded-lg border border-border/60 bg-surface-elevated/60 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                Recommended fix
              </div>
              <p className="mt-1 text-sm text-foreground/90">{issue.recommendation}</p>
            </div>
          )}
          {issue.technical && (
            <div className="mt-2 font-mono text-xs text-muted-foreground/80">
              {issue.technical}
            </div>
          )}
          {issue.severity !== "healthy" && (
            <ExplainButton
              domain={domain}
              issueTitle={issue.title}
              issueDetail={issue.explanation + (issue.technical ? " · " + issue.technical : "")}
              hostingProvider={hostingProvider}
            />
          )}
        </div>
      </div>
    </div>
  );
}


export function DiagnosticReportView({ report }: { report: DiagnosticReport }) {
  const [showTech, setShowTech] = useState(false);
  const order: Severity[] = ["critical", "warning", "healthy", "info"];
  const issues = [...report.issues].sort(
    (a, b) => order.indexOf(a.severity) - order.indexOf(b.severity),
  );
  const critical = issues.filter((i) => i.severity === "critical").length;
  const warning = issues.filter((i) => i.severity === "warning").length;
  const healthy = issues.filter((i) => i.severity === "healthy").length;

  return (
    <div className="space-y-6">
      <div className="glass rounded-2xl p-6 md:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-5">
            <ScoreRing score={report.score} />
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">
                Diagnostic report
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-foreground md:text-3xl">
                {report.domain}
              </h2>
              <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                {report.summary}
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <Stat label="Critical" value={critical} tone="critical" />
            <Stat label="Warning" value={warning} tone="warning" />
            <Stat label="Healthy" value={healthy} tone="healthy" />
          </div>
        </div>
      </div>

      <ServerInfoCard report={report} />

      {(report.providers.dns || report.providers.hosting) && (
        <div className="grid gap-3 md:grid-cols-2">
          {report.providers.dns && <ProviderCard provider={report.providers.dns} />}
          {report.providers.hosting && <ProviderCard provider={report.providers.hosting} />}
        </div>
      )}



      <div className="space-y-3">
        {issues.map((i) => (
          <IssueCard
            key={i.id}
            issue={i}
            domain={report.domain}
            hostingProvider={report.providers.hosting?.name ?? report.providers.dns?.name}
          />
        ))}
      </div>

      <div className="glass rounded-xl">
        <button
          onClick={() => setShowTech((s) => !s)}
          className="flex w-full items-center justify-between px-5 py-4 text-left"
        >
          <span className="flex items-center gap-2 font-medium">
            <Server className="h-4 w-4 text-primary" /> Technical details
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${showTech ? "rotate-180" : ""}`}
          />
        </button>
        {showTech && (
          <div className="space-y-4 border-t border-border px-5 py-4 font-mono text-xs">
            <TechRow icon={<Globe className="h-4 w-4" />} label="DNS A" copy={report.technical.dns.a.join(", ")}>
              {report.technical.dns.a.join(", ") || "—"}
            </TechRow>
            <TechRow icon={<Globe className="h-4 w-4" />} label="DNS AAAA" copy={report.technical.dns.aaaa.join(", ")}>
              {report.technical.dns.aaaa.join(", ") || "—"}
            </TechRow>
            <TechRow icon={<Server className="h-4 w-4" />} label="Nameservers" copy={report.technical.dns.ns.join(", ")}>
              {report.technical.dns.ns.join(", ") || "—"}
            </TechRow>
            {report.technical.rdap && (
              <>
                <TechRow icon={<ShieldCheck className="h-4 w-4" />} label="Registrar">
                  {report.technical.rdap.registrar ?? "—"}
                </TechRow>
                <TechRow icon={<Clock className="h-4 w-4" />} label="Expires">
                  {report.technical.rdap.expiration
                    ? new Date(report.technical.rdap.expiration).toLocaleDateString()
                    : "—"}
                </TechRow>
              </>
            )}
            {report.technical.http && (
              <>
                <TechRow icon={<Globe className="h-4 w-4" />} label="HTTP status">
                  {report.technical.http.status ?? "no response"}
                </TechRow>
                <TechRow icon={<Clock className="h-4 w-4" />} label="Response time">
                  {report.technical.http.responseTimeMs}ms
                </TechRow>
                <TechRow icon={<Server className="h-4 w-4" />} label="Server">
                  {report.technical.http.server ?? "—"}
                </TechRow>
                {report.technical.http.wordpress && (
                  <TechRow icon={<Globe className="h-4 w-4" />} label="CMS">
                    WordPress detected
                  </TechRow>
                )}
                {report.technical.http.redirectChain.length > 1 && (
                  <div>
                    <div className="mb-1 text-muted-foreground">Redirect chain</div>
                    {report.technical.http.redirectChain.map((r, idx) => (
                      <div key={idx} className="text-foreground/80">
                        [{r.status}] {r.url}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: Severity;
}) {
  const cfg = sevConfig[tone];
  return (
    <div
      className={`flex min-w-[78px] flex-col items-center rounded-lg border px-3 py-2 ${cfg.className}`}
    >
      <div className="font-display text-2xl font-bold">{value}</div>
      <div className="text-[10px] uppercase tracking-widest opacity-80">{label}</div>
    </div>
  );
}

function TechRow({
  icon,
  label,
  children,
  copy,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  copy?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 text-primary">{icon}</div>
      <div className="w-32 shrink-0 text-muted-foreground">{label}</div>
      <div className="min-w-0 flex-1 break-all text-foreground">{children}</div>
      {copy && copy.length > 0 && <CopyButton value={copy} label={`Copy ${label}`} />}
    </div>
  );
}

function ServerInfoCard({ report }: { report: DiagnosticReport }) {
  const http = report.technical.http;
  const ip = report.technical.dns.a[0] ?? report.technical.dns.aaaa[0] ?? "—";
  const ns = report.technical.dns.ns.slice(0, 2).join(", ") || "—";
  const status = http?.status ? `HTTP ${http.status}` : "—";
  const https = http?.finalUrl.startsWith("https://") ? "Yes" : "No";
  const items = [
    { label: "Server IP", value: ip },
    { label: "Nameservers", value: ns },
    { label: "HTTP Status", value: status },
    { label: "HTTPS", value: https },
  ];
  return (
    <div className="glass rounded-2xl p-6">
      <div className="mb-4 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        Server Information
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {items.map((it) => (
          <div key={it.label}>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {it.label}
            </div>
            <div className="mt-1 break-all font-mono text-sm text-foreground">{it.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
