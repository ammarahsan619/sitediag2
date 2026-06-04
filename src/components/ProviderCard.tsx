import type { ProviderMatch } from "@/lib/provider-detect";
import { Cloud, Mail, Network, Server } from "lucide-react";

const ICONS = {
  hosting: Server,
  dns: Network,
  email: Mail,
  cdn: Cloud,
} as const;

const LABELS = {
  hosting: "Hosting",
  dns: "DNS / Registrar",
  email: "Email provider",
  cdn: "CDN / Proxy",
} as const;

export function ProviderCard({ provider }: { provider: ProviderMatch }) {
  const Icon = ICONS[provider.category];
  return (
    <div className="glass flex items-start gap-4 rounded-xl p-5">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          {LABELS[provider.category]}
        </div>
        <div className="mt-0.5 font-display text-lg font-bold">{provider.name}</div>
        <p className="mt-1 text-sm text-muted-foreground">{provider.hint}</p>
      </div>
    </div>
  );
}
