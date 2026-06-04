import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type Json =
  | string
  | number
  | boolean
  | null
  | { [k: string]: Json }
  | Json[];

const KindZ = z.enum(["website", "email", "speed", "smtp"]);

const PayloadZ: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(PayloadZ),
    z.record(PayloadZ),
  ]),
);

export const saveReport = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      kind: KindZ,
      domain: z.string().min(1).max(253),
      payload: PayloadZ,
    }),
  )
  .handler(async ({ data }): Promise<{ id: string }> => {
    const { data: row, error } = await supabaseAdmin
      .from("reports")
      .insert({
        kind: data.kind,
        domain: data.domain,
        payload: data.payload as never,
      })
      .select("id")
      .single();
    if (error || !row) {
      throw new Error(error?.message ?? "Failed to save report");
    }
    return { id: row.id };
  });

export interface SavedReport {
  id: string;
  kind: "website" | "email" | "speed" | "smtp";
  domain: string;
  payload: Json;
  created_at: string;
}

export const getReport = createServerFn({ method: "GET" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }): Promise<SavedReport | null> => {
    const { data: row, error } = await supabaseAdmin
      .from("reports")
      .select("id, kind, domain, payload, created_at")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;
    return row as SavedReport;
  });

