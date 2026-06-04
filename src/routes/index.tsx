import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  Activity,
  Gauge,
  Globe,
  Loader2,
  Mail,
  Search,
  Server,
} from "lucide-react";
import { runDiagnostics, type DiagnosticReport } from "@/lib/diagnostics.functions";
import {
  runEmailDiagnostics,
  type EmailReport,
} from "@/lib/email-diagnostics.functions";
import { runSpeedTest, type SpeedReport } from "@/lib/speed.functions";
import { runSmtpTest, type SmtpReport } from "@/lib/smtp.functions";
import { DiagnosticReportView } from "@/components/DiagnosticReportView";
import { EmailReportView } from "@/components/EmailReportView";
import { SpeedReportView } from "@/components/SpeedReportView";
import { SmtpReportView } from "@/components/SmtpReportView";
import { ShareAndExport } from "@/components/ShareAndExport";
import { validateInput } from "@/lib/validation";

type Tab = "website" | "email" | "speed" | "smtp";

const TABS: {
  id: Tab;
  label: string;
  short: string;
  Icon: typeof Globe;
  cta: string;
  placeholder: string;
  helper: string;
}[] = [
  { id: "website", label: "Website", short: "Web", Icon: Globe, cta: "Diagnose", placeholder: "example.com", helper: "Checks DNS, SSL, redirects, response time & hosting suspension." },
  { id: "email", label: "Email / MX", short: "Email", Icon: Mail, cta: "Check", placeholder: "yourdomain.com", helper: "Checks MX, SPF, DMARC, DKIM, blacklists & provider." },
  { id: "speed", label: "Speed", short: "Speed", Icon: Gauge, cta: "Test", placeholder: "example.com", helper: "Measures TTFB and full load time across multiple samples." },
  { id: "smtp", label: "SMTP", short: "SMTP", Icon: Server, cta: "Test", placeholder: "yourdomain.com", helper: "Live connection test to your mail server on port 25." },
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SiteDiag — Website, Email, Speed & SMTP diagnostics" },
      {
        name: "description",
        content:
          "Diagnose website, email (MX/SPF/DMARC/DKIM), speed and SMTP issues in plain English. No signup, no expertise required.",
      },
      { property: "og:title", content: "SiteDiag — Website Diagnostics" },
      {
        property: "og:description",
        content: "Find out why your website or email isn't working in 30 seconds.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const [tab, setTab] = useState<Tab>("website");
  const [input, setInput] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const reportRef = useRef<HTMLDivElement | null>(null);

  const runWebsite = useServerFn(runDiagnostics);
  const runEmail = useServerFn(runEmailDiagnostics);
  const runSpeed = useServerFn(runSpeedTest);
  const runSmtp = useServerFn(runSmtpTest);

  const website = useMutation<DiagnosticReport, Error, string>({
    mutationFn: (v) => runWebsite({ data: { input: v } }),
  });
  const email = useMutation<EmailReport, Error, string>({
    mutationFn: (v) => runEmail({ data: { input: v } }),
  });
  const speed = useMutation<SpeedReport, Error, string>({
    mutationFn: (v) => runSpeed({ data: { input: v } }),
  });
  const smtp = useMutation<SmtpReport, Error, string>({
    mutationFn: (v) => runSmtp({ data: { input: v } }),
  });

  const active =
    tab === "website" ? website : tab === "email" ? email : tab === "speed" ? speed : smtp;
  const currentTab = TABS.find((t) => t.id === tab)!;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const v = input.trim();
    if (!v) return;
    const result = validateInput(v, tab);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    active.mutate(result.domain);
  };

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Activity className="h-5 w-5" strokeWidth={2.5} />
          </div>
          <span className="font-display text-xl font-bold tracking-tight">SiteDiag</span>
        </div>
        <nav className="hidden gap-8 text-sm text-muted-foreground md:flex">
          <a href="#checks" className="hover:text-foreground">What we check</a>
        </nav>
      </header>

      <section className="relative overflow-hidden">
        <div className="grid-bg absolute inset-0 opacity-40" />
        <div className="relative mx-auto max-w-4xl px-6 pt-8 pb-10 text-center md:pt-14">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-surface/60 px-4 py-1.5 text-xs text-muted-foreground backdrop-blur">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            Live diagnostics · no signup required
          </div>
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">
            Diagnose your domain
            <br />
            <span className="bg-gradient-to-r from-primary to-success bg-clip-text text-transparent">
              in seconds.
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground">
            Website, email, speed and SMTP — clear answers in plain English.
          </p>

          <div className="mx-auto mt-8 max-w-2xl">
            <div className="mb-2 text-left text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Choose what to diagnose
            </div>
            <div
              role="tablist"
              aria-label="Diagnostic mode"
              className="glass grid grid-cols-4 gap-1 rounded-t-2xl rounded-b-none border-b-0 p-1.5"
            >
              {TABS.map((t) => {
                const Icon = t.Icon;
                const isActive = t.id === tab;
                return (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setTab(t.id)}
                    className={`inline-flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-xs font-semibold transition sm:flex-row sm:gap-2 sm:text-sm ${
                      isActive
                        ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                        : "text-muted-foreground hover:bg-surface-elevated/60 hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">{t.label}</span>
                    <span className="sm:hidden">{t.short}</span>
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleSubmit}
              className="glass flex items-center gap-2 rounded-b-2xl rounded-t-none border-t-0 p-2 shadow-2xl"
            >
              <div className="flex flex-1 items-center gap-3 px-3">
                <currentTab.Icon className="h-5 w-5 text-primary" />
                <input
                  type="text"
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder={currentTab.placeholder}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={253}
                  className="w-full bg-transparent py-3 text-base outline-none placeholder:text-muted-foreground/60"
                />
              </div>
              <button
                type="submit"
                disabled={active.isPending || !input.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {active.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Running…
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" /> {currentTab.cta}
                  </>
                )}
              </button>
            </form>

            {validationError ? (
              <div className="mt-2 text-center text-xs text-destructive">{validationError}</div>
            ) : (
              <div className="mt-2 text-center text-xs text-muted-foreground">
                {currentTab.helper}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 pb-24">
        {active.isError && (
          <div className="glass rounded-xl border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            Something went wrong: {active.error.message}
          </div>
        )}

        {active.data && (
          <>
            <div className="mb-4">
              <ShareAndExport
                kind={tab}
                domain={
                  tab === "website" && website.data
                    ? website.data.domain
                    : tab === "email" && email.data
                      ? email.data.domain
                      : tab === "speed" && speed.data
                        ? speed.data.domain
                        : smtp.data?.domain ?? ""
                }
                payload={active.data}
                targetRef={reportRef}
              />
            </div>
            <div ref={reportRef}>
              {tab === "website" && website.data && <DiagnosticReportView report={website.data} />}
              {tab === "email" && email.data && <EmailReportView report={email.data} />}
              {tab === "speed" && speed.data && <SpeedReportView report={speed.data} />}
              {tab === "smtp" && smtp.data && <SmtpReportView report={smtp.data} />}
            </div>
          </>
        )}

        {!active.data && !active.isPending && (
          <div id="checks" className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <FeatureCard
              icon={<Globe className="h-5 w-5" />}
              title="Website"
              text="DNS, SSL, redirects, response time and hosting suspension."
            />
            <FeatureCard
              icon={<Mail className="h-5 w-5" />}
              title="Email / MX"
              text="MX records, SPF, DMARC, DKIM, blacklists, provider."
            />
            <FeatureCard
              icon={<Gauge className="h-5 w-5" />}
              title="Speed"
              text="TTFB and full load time across multiple samples."
            />
            <FeatureCard
              icon={<Server className="h-5 w-5" />}
              title="SMTP"
              text="Live connection test to your mail server with STARTTLS."
            />
          </div>
        )}
      </section>

      <footer className="border-t border-border/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-6 text-xs text-muted-foreground md:flex-row">
          <div>© {new Date().getFullYear()} SiteDiag — built for hosting customers.</div>
          <div>Made for non-technical website owners.</div>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="glass rounded-xl p-5">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
        {icon}
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
