import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Activity, ArrowLeft } from "lucide-react";
import { getReport } from "@/lib/reports.functions";
import { DiagnosticReportView } from "@/components/DiagnosticReportView";
import { EmailReportView } from "@/components/EmailReportView";
import { SpeedReportView } from "@/components/SpeedReportView";
import { SmtpReportView } from "@/components/SmtpReportView";
import type { DiagnosticReport } from "@/lib/diagnostics.functions";
import type { EmailReport } from "@/lib/email-diagnostics.functions";
import type { SpeedReport } from "@/lib/speed.functions";
import type { SmtpReport } from "@/lib/smtp.functions";

export const Route = createFileRoute("/r/$id")({
  loader: async ({ params }) => {
    const report = await getReport({ data: { id: params.id } });
    if (!report) throw notFound();
    return { report };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          {
            title: `${loaderData.report.kind.toUpperCase()} report for ${loaderData.report.domain} — SiteDiag`,
          },
          {
            name: "description",
            content: `Shared diagnostic report for ${loaderData.report.domain}.`,
          },
        ]
      : [{ title: "Shared report — SiteDiag" }],
  }),
  notFoundComponent: NotFound,
  errorComponent: ({ error }) => (
    <div className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="font-display text-2xl font-bold">Couldn't load report</h1>
      <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
    </div>
  ),
  component: SharedReport,
});

function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="font-display text-2xl font-bold">Report not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This share link is invalid or has been removed.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Run a new diagnostic
      </Link>
    </div>
  );
}

function SharedReport() {
  const { report } = Route.useLoaderData();
  const date = new Date(report.created_at).toLocaleString();
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Activity className="h-5 w-5" strokeWidth={2.5} />
          </div>
          <span className="font-display text-xl font-bold tracking-tight">SiteDiag</span>
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-elevated/60 px-3 py-2 text-xs font-medium hover:border-primary/40"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Run your own diagnostic
        </Link>
      </header>

      <section className="mx-auto max-w-4xl px-6 pb-24">
        <div className="mb-6 text-center">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Shared {report.kind} report
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold">{report.domain}</h1>
          <p className="mt-1 text-xs text-muted-foreground">Captured {date}</p>
        </div>

        {report.kind === "website" && (
          <DiagnosticReportView report={report.payload as unknown as DiagnosticReport} />
        )}
        {report.kind === "email" && (
          <EmailReportView report={report.payload as unknown as EmailReport} />
        )}
        {report.kind === "speed" && (
          <SpeedReportView report={report.payload as unknown as SpeedReport} />
        )}
        {report.kind === "smtp" && (
          <SmtpReportView report={report.payload as unknown as SmtpReport} />
        )}
      </section>
    </div>
  );
}
