import type { EmailCheck, EmailReport, EmailSeverity } from "@/lib/email-diagnostics.functions";
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Key,
  Mail,
  Shield,
  ShieldAlert,
  ShieldBan,
  XCircle,
} from "lucide-react";
import { CopyButton } from "./CopyButton";
import { ProviderCard } from "./ProviderCard";
import { EmailDeliveryTracker } from "./EmailDeliveryTracker";
import { ExplainButton } from "./ExplainButton";

const sevConfig: Record<
  EmailSeverity,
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
    label: "Pass",
    className: "bg-success/15 text-success border-success/30",
    Icon: CheckCircle2,
  },
  info: {
    label: "Info",
    className: "bg-muted text-muted-foreground border-border",
    Icon: Globe,
  },
};

const iconFor = (id: string) => {
  if (id === "mx") return Mail;
  if (id === "spf") return Shield;
  if (id === "dmarc") return ShieldAlert;
  if (id === "dkim") return Key;
  if (id === "blacklist") return ShieldBan;
  return Mail;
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
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Score</div>
      </div>
    </div>
  );
}

function CheckCard({
  check,
  domain,
  emailProvider,
}: {
  check: EmailCheck;
  domain: string;
  emailProvider?: string;
}) {
  const cfg = sevConfig[check.severity];
  const Icon = iconFor(check.id);
  return (
    <div className="glass rounded-xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Icon className="h-4 w-4" />
          </div>
          <h3 className="font-semibold">{check.title}</h3>
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${cfg.className}`}
        >
          {cfg.label}
        </span>
      </div>
      <p className="mt-3 text-sm text-foreground/90">{check.message}</p>
      {check.detail && (
        <p className="mt-1 text-xs text-muted-foreground">{check.detail}</p>
      )}
      {check.severity !== "healthy" && (
        <ExplainButton
          domain={domain}
          issueTitle={check.title + " — " + check.message}
          issueDetail={check.detail}
          emailProvider={emailProvider}
        />
      )}
    </div>
  );
}


export function EmailReportView({ report }: { report: EmailReport }) {
  return (
    <div className="space-y-6">
      <div className="glass rounded-2xl p-6 md:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center">
          <ScoreRing score={report.score} />
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl font-bold md:text-3xl">
                Email security:{" "}
                <span
                  className={
                    report.score >= 80
                      ? "text-success"
                      : report.score >= 50
                        ? "text-warning"
                        : "text-destructive"
                  }
                >
                  {report.score >= 80 ? "Excellent" : report.score >= 50 ? "Fair" : "Poor"}
                </span>
              </h2>
              {report.provider && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated/60 px-3 py-1 text-xs">
                  <span className="h-2 w-2 rounded-full bg-primary" />
                  {report.provider}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{report.summary}</p>
          </div>
        </div>
      </div>

      <EmailDeliveryTracker report={report} />

      <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        Detailed email diagnostics for {report.domain}
      </div>


      <div className="grid gap-3 md:grid-cols-2">
        {report.checks.map((c) => (
          <CheckCard
            key={c.id}
            check={c}
            domain={report.domain}
            emailProvider={report.providerInfo?.name ?? report.provider ?? undefined}
          />
        ))}
      </div>

      {report.providerInfo && <ProviderCard provider={report.providerInfo} />}

      {report.mx.length > 0 && (
        <div className="glass overflow-hidden rounded-xl">
          <div className="grid grid-cols-[60px_1fr_auto] gap-2 border-b border-border px-5 py-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            <div>Pri</div>
            <div>Mail Server</div>
            <div className="text-right">Copy</div>
          </div>
          {report.mx.map((m) => (
            <div
              key={`${m.priority}-${m.host}`}
              className="grid grid-cols-[60px_1fr_auto] items-center gap-2 border-b border-border/40 px-5 py-3 text-sm last:border-b-0"
            >
              <div className="font-mono">{m.priority}</div>
              <div className="break-all font-mono text-foreground/90">{m.host}</div>
              <CopyButton value={`${m.priority} ${m.host}`} label="Copy MX record" />
            </div>
          ))}
        </div>
      )}

      {report.spf && (
        <RecordCard label="SPF (TXT @ root)" value={report.spf} />
      )}
      {report.dmarc && (
        <RecordCard label={`DMARC (TXT @ _dmarc.${report.domain})`} value={report.dmarc} />
      )}
      {report.dkim.map((d) => (
        <RecordCard
          key={d.selector}
          label={`DKIM (TXT @ ${d.selector}._domainkey.${report.domain})`}
          value={d.record}
        />
      ))}
    </div>
  );
}

function RecordCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass rounded-xl p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          {label}
        </div>
        <CopyButton value={value} label={`Copy ${label}`} />
      </div>
      <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-surface-elevated/60 p-3 font-mono text-xs text-foreground/90">
        {value}
      </pre>
    </div>
  );
}
