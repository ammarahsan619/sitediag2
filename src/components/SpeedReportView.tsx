import type { SpeedReport } from "@/lib/speed.functions";
import { Gauge, Zap } from "lucide-react";

function ratingColor(r: SpeedReport["rating"]) {
  return r === "fast"
    ? "text-success"
    : r === "ok"
      ? "text-primary"
      : r === "slow"
        ? "text-warning"
        : "text-destructive";
}

function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(2)} MB`;
}

export function SpeedReportView({ report }: { report: SpeedReport }) {
  const color = ratingColor(report.rating);
  const label = report.rating.replace("-", " ");
  const gradeColor =
    report.grade === "A"
      ? "from-success/30 to-success/5 text-success border-success/40"
      : report.grade === "B"
        ? "from-success/20 to-success/5 text-success border-success/30"
        : report.grade === "C"
          ? "from-warning/20 to-warning/5 text-warning border-warning/30"
          : report.grade === "D"
            ? "from-warning/30 to-warning/5 text-warning border-warning/40"
            : "from-destructive/30 to-destructive/5 text-destructive border-destructive/40";
  return (
    <div className="space-y-6">
      <div className="glass rounded-2xl p-6 md:p-8">
        <div className="flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-5">
            <div
              className={`flex h-28 w-28 shrink-0 flex-col items-center justify-center rounded-2xl border bg-gradient-to-br ${gradeColor}`}
            >
              <div className="font-display text-6xl font-bold leading-none">{report.grade}</div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-widest opacity-80">
                Grade
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Speed test · {report.domain}
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold md:text-3xl">
                <span className={color}>{report.gradeLabel}</span>
              </h2>
              <p className="mt-2 max-w-md text-sm text-muted-foreground">{report.gradeContext}</p>
              <p className="mt-1 text-xs text-muted-foreground/80">{report.summary} ({label})</p>
            </div>
          </div>
          <div className="flex gap-3">
            <Metric
              icon={<Zap className="h-4 w-4" />}
              label="Avg TTFB"
              value={`${report.averageTtfbMs}ms`}
            />
            <Metric
              icon={<Gauge className="h-4 w-4" />}
              label="Avg load"
              value={`${report.averageTotalMs}ms`}
            />
          </div>
        </div>
      </div>

      <div className="glass rounded-xl p-5">
        <div className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Samples
        </div>
        <div className="space-y-2">
          {report.samples.map((s, i) => (
            <div key={i} className="flex items-center gap-3 text-sm">
              <div className="w-16 text-muted-foreground">Run {i + 1}</div>
              <div className="flex-1">
                <div className="h-2 overflow-hidden rounded-full bg-surface-elevated">
                  <div
                    className="h-full bg-primary"
                    style={{
                      width: `${Math.min(100, (s.totalMs / Math.max(1, Math.max(...report.samples.map((x) => x.totalMs)))) * 100)}%`,
                    }}
                  />
                </div>
              </div>
              <div className="w-20 text-right font-mono">{s.totalMs}ms</div>
              <div className="w-16 text-right text-xs text-muted-foreground">
                HTTP {s.status || "—"}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
          <span>Page size: {formatBytes(report.contentBytes)}</span>
          {report.contentType && <span>Type: {report.contentType.split(";")[0]}</span>}
        </div>
      </div>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-elevated/60 px-4 py-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon} {label}
      </div>
      <div className="mt-1 font-display text-xl font-bold">{value}</div>
    </div>
  );
}
