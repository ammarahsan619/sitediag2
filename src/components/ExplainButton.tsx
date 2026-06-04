import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { explainIssue, type ExplainResult } from "@/lib/ai-explain.functions";
import { Loader2, Sparkles } from "lucide-react";
import { useState } from "react";

interface Props {
  domain: string;
  issueTitle: string;
  issueDetail?: string;
  hostingProvider?: string;
  emailProvider?: string;
}

export function ExplainButton(props: Props) {
  const explain = useServerFn(explainIssue);
  const [open, setOpen] = useState(false);
  const mutation = useMutation<ExplainResult, Error, void>({
    mutationFn: () =>
      explain({
        data: {
          domain: props.domain,
          issueTitle: props.issueTitle,
          issueDetail: props.issueDetail,
          hostingProvider: props.hostingProvider,
          emailProvider: props.emailProvider,
        },
      }),
  });

  const handleClick = () => {
    if (!open) {
      setOpen(true);
      if (!mutation.data && !mutation.isPending) mutation.mutate();
    } else {
      setOpen(false);
    }
  };

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition hover:bg-primary/20"
      >
        {mutation.isPending ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Sparkles className="h-3 w-3" />
        )}
        {open ? "Hide AI fix" : "Explain & fix with AI"}
      </button>

      {open && (
        <div className="mt-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
          {mutation.isPending && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" /> Asking the AI…
            </div>
          )}
          {mutation.isError && (
            <div className="text-destructive">{mutation.error.message}</div>
          )}
          {mutation.data && (
            <div className="space-y-2">
              <p className="text-foreground/90">{mutation.data.explanation}</p>
              {mutation.data.steps.length > 0 && (
                <ol className="ml-4 list-decimal space-y-1 text-foreground/90">
                  {mutation.data.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
