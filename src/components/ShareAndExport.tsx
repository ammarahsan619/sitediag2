import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { saveReport } from "@/lib/reports.functions";
import { Check, Download, Link2, Loader2 } from "lucide-react";
import { useState, type RefObject } from "react";
import { toast } from "sonner";

interface Props {
  kind: "website" | "email" | "speed" | "smtp";
  domain: string;
  payload: unknown;
  targetRef: RefObject<HTMLElement | null>;
}

export function ShareAndExport({ kind, domain, payload, targetRef }: Props) {
  const save = useServerFn(saveReport);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const share = useMutation({
    mutationFn: () =>
      save({ data: { kind, domain, payload: payload as never } }),
    onSuccess: async ({ id }) => {
      const url = `${window.location.origin}/r/${id}`;
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        toast.success("Share link copied to clipboard", { description: url });
      } catch {
        toast.success("Report saved", { description: url });
      }
    },
    onError: (e: Error) => toast.error("Couldn't save report", { description: e.message }),
  });

  const onExportPdf = async () => {
    const el = targetRef.current;
    if (!el) return;
    setExporting(true);
    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import("html2canvas-pro"),
        import("jspdf"),
      ]);
      const canvas = await html2canvas(el, {
        backgroundColor: "#09090f",
        scale: 2,
        useCORS: true,
      });
      const imgData = canvas.toDataURL("image/jpeg", 0.92);
      const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgW = pageW;
      const imgH = (canvas.height * imgW) / canvas.width;
      let heightLeft = imgH;
      let position = 0;
      pdf.addImage(imgData, "JPEG", 0, position, imgW, imgH);
      heightLeft -= pageH;
      while (heightLeft > 0) {
        position = heightLeft - imgH;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, position, imgW, imgH);
        heightLeft -= pageH;
      }
      pdf.save(`sitediag-${kind}-${domain}.pdf`);
    } catch (e) {
      toast.error("PDF export failed", { description: (e as Error).message });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => share.mutate()}
        disabled={share.isPending}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-elevated/60 px-3 py-2 text-xs font-medium transition hover:border-primary/40 disabled:opacity-50"
      >
        {share.isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : copied ? (
          <Check className="h-3.5 w-3.5 text-success" />
        ) : (
          <Link2 className="h-3.5 w-3.5" />
        )}
        {copied ? "Link copied" : "Share report"}
      </button>
      <button
        type="button"
        onClick={onExportPdf}
        disabled={exporting}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-elevated/60 px-3 py-2 text-xs font-medium transition hover:border-primary/40 disabled:opacity-50"
      >
        {exporting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
        Export PDF
      </button>
    </div>
  );
}
