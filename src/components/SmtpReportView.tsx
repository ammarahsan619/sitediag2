import type { SmtpReport } from "@/lib/smtp.functions";
import { AlertTriangle, CheckCircle2, Lock, Server, XCircle } from "lucide-react";
import { SmtpPortGuide } from "./SmtpPortGuide";

export function SmtpReportView({ report }: { report: SmtpReport }) {
  const sevColor =
    report.severity === "healthy"
      ? "text-success"
      : report.severity === "warning"
        ? "text-warning"
        : "text-destructive";
  const SevIcon =
    report.severity === "healthy"
      ? CheckCircle2
      : report.severity === "warning"
        ? AlertTriangle
        : XCircle;

  return (
    <div className="space-y-6">
      <div className="glass rounded-2xl p-6 md:p-8">
        <div className="flex items-start gap-4">
          <div className={`flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 ${sevColor}`}>
            <SevIcon className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
              SMTP test · {report.domain}
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold md:text-3xl">
              {report.connected ? (
                <span className="text-success">Connected</span>
              ) : (
                <span className="text-destructive">Connection failed</span>
              )}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">{report.summary}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <InfoCard
          icon={<Server className="h-4 w-4" />}
          label="Mail server"
          value={report.mxHost ?? "—"}
          sub={`Port ${report.port}`}
        />
        <InfoCard
          icon={<Lock className="h-4 w-4" />}
          label="STARTTLS"
          value={report.supportsStartTls ? "Supported" : "Not advertised"}
          sub={report.supportsAuth ? `AUTH: ${report.authMethods.join(", ")}` : "No AUTH advertised"}
          tone={report.supportsStartTls ? "good" : "warn"}
        />
      </div>

      {report.banner && (
        <div className="glass rounded-xl p-5">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Server banner
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-surface-elevated/60 p-3 font-mono text-xs text-foreground/90">
            {report.banner}
          </pre>
        </div>
      )}

      {report.ehloResponse && (
        <div className="glass rounded-xl p-5">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            EHLO response
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-surface-elevated/60 p-3 font-mono text-xs text-foreground/90">
            {report.ehloResponse}
          </pre>
        </div>
      )}

      {report.error && (
        <div className="glass rounded-xl border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {report.error}
        </div>
      )}

      <SmtpPortGuide testedPort={report.port} />
    </div>
  );
}

function InfoCard({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone?: "good" | "warn";
}) {
  const color = tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : "";
  return (
    <div className="glass rounded-xl p-5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon} {label}
      </div>
      <div className={`mt-2 break-all font-display text-lg font-bold ${color}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}
