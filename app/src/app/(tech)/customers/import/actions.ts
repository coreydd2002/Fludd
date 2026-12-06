"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireTech } from "@/lib/auth";
import { logEvents } from "@/lib/events";
import { parsePools } from "@/lib/import/pools";
import { createClient } from "@/lib/supabase/server";

export type ImportState = { error?: string };

/** Above this, one paste is probably a mistake rather than a pool list. */
const MAX_ROWS = 500;

/**
 * Imports a pasted block of pools.
 *
 * Re-parses on the server rather than trusting what the preview worked out.
 * The browser runs the same pure function to render that preview, but a Server
 * Action is reachable by direct POST, so what the client calculated is a
 * suggestion, not an input.
 */
export async function importPools(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const { tech, company } = await requireTech();

  const { rows } = parsePools(String(formData.get("paste") ?? ""));
  if (rows.length === 0) return { error: "Nothing to import — check the preview for errors." };
  if (rows.length > MAX_ROWS) {
    return { error: `That's ${rows.length} rows. Import ${MAX_ROWS} or fewer at a time.` };
  }

  const supabase = await createClient();

  const { data: inserted, error } = await supabase
    .from("customers")
    .insert(rows.map((row) => ({ ...row, company_id: company.id })))
    .select("id, service_weekday");

  if (error) return { error: error.message };

  // Every pool gets the company's standard checklist, exactly as the one-at-a-
  // time form does. Without it an imported pool opens to an empty visit screen.
  const { data: defaults } = await supabase
    .from("default_checklist_items")
    .select("label, position")
    .eq("company_id", company.id)
    .order("position");

  if (defaults && defaults.length > 0) {
    await supabase.from("customer_checklist_items").insert(
      inserted.flatMap((customer) =>
        defaults.map((item) => ({
          customer_id: customer.id,
          label: item.label,
          position: item.position,
        })),
      ),
    );
  }

  // Counted the same way as scheduling a pool by hand, so the metric means one
  // thing. `via` separates the two when that distinction matters.
  await logEvents(
    inserted
      .filter((customer) => customer.service_weekday !== null)
      .map((customer) => ({
        name: "pool_scheduled" as const,
        companyId: company.id,
        techId: tech.id,
        customerId: customer.id,
        props: { via: "import" },
      })),
  );

  revalidatePath("/");
  revalidatePath("/customers");
  redirect("/customers");
}
