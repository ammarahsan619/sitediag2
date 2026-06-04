import { Info } from "lucide-react";

const PORTS = [
  {
    port: 587,
    name: "Submission (STARTTLS)",
    use: "Use this for sending email from your app or mail client.",
    tone: "primary",
  },
  {
    port: 465,
    name: "SMTPS (implicit TLS)",
    use: "Older alternative to 587. Still widely supported.",
    tone: "muted",
  },
  {
    port: 25,
    name: "Server-to-server",
    use: "Mail servers talking to each other. Often blocked by ISPs for outbound use.",
    tone: "muted",
  },
] as const;

export function SmtpPortGuide({ testedPort }: { testedPort: number }) {
  return (
    <div className="glass rounded-xl p-5">
      <div className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        <Info className="h-3.5 w-3.5" /> Which SMTP port should I use?
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {PORTS.map((p) => {
          const active = p.port === testedPort;
          return (
            <div
              key={p.port}
              className={`rounded-lg border p-3 ${active ? "border-primary/50 bg-primary/5" : "border-border bg-surface-elevated/40"}`}
            >
              <div className="flex items-baseline gap-2">
                <div className="font-display text-xl font-bold">{p.port}</div>
                <div className="text-xs text-muted-foreground">{p.name}</div>
              </div>
              <p className="mt-1 text-xs text-foreground/80">{p.use}</p>
              {active && (
                <div className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-primary">
                  Tested above
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        If port 25 fails but 587 works in your mail client, your ISP is blocking outbound port 25 — that's normal for residential connections.
      </p>
    </div>
  );
}
