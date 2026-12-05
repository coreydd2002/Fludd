"use client";

import { useActionState, useMemo, useState } from "react";

import { Button, Card, FormError } from "@/components/ui";
import { parsePools } from "@/lib/import/pools";
import { weekdayName } from "@/lib/routing/schedule";

import { importPools, type ImportState } from "./actions";

const PLACEHOLDER = `Ana\tLopez\tana@example.com\t900 N 700 W, Provo UT\tTuesday\t45
Ben\tOkafor\tben@example.com\t14 Lakeview Dr\tThursday`;

/**
 * Paste, check, import.
 *
 * The preview runs the same parser the server will run — it is pure, so it
 * works in the browser — which means what you see here is what gets inserted,
 * rather than a second implementation that can disagree with the first.
 */
export function ImportForm() {
  const [paste, setPaste] = useState("");
  const [state, formAction, pending] = useActionState<ImportState, FormData>(importPools, {});

  const { rows, errors } = useMemo(() => parsePools(paste), [paste]);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Card>
        <h2 className="text-lg">Paste your pools</h2>
        <p className="text-ink-soft mt-1 text-sm">
          One pool per line, from a spreadsheet or typed out:{" "}
          <strong>first name, last name, email, address</strong>, then optionally a service day and
          how many minutes it takes.
        </p>

        <textarea
          name="paste"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          rows={10}
          spellCheck={false}
          placeholder={PLACEHOLDER}
          aria-label="Pools to import"
          className="bg-card text-ink ring-line focus:ring-brand mt-4 w-full rounded-sm px-3 py-2.5 font-mono text-xs ring-1 focus:ring-2 focus:outline-none"
        />

        <p className="text-ink-faint mt-2 text-xs">
          Copying straight out of Excel or Google Sheets works — leave the columns in that order.
        </p>
      </Card>

      {errors.length > 0 ? (
        <Card>
          <h2 className="text-warn text-lg">
            {errors.length} {errors.length === 1 ? "line needs" : "lines need"} fixing
          </h2>
          <p className="text-ink-soft mt-1 text-sm">
            These are skipped. Everything else still imports.
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {errors.slice(0, 20).map((error) => (
              <li key={error.line} className="bg-warn-tint rounded-sm px-3 py-2 text-xs">
                <span className="text-warn font-bold">Line {error.line}</span>{" "}
                <span className="text-ink-soft">— {error.reason}</span>
                <p className="text-ink-faint mt-1 truncate font-mono">{error.text}</p>
              </li>
            ))}
          </ul>
          {errors.length > 20 ? (
            <p className="text-ink-faint mt-2 text-xs">…and {errors.length - 20} more.</p>
          ) : null}
        </Card>
      ) : null}

      {rows.length > 0 ? (
        <Card>
          <h2 className="text-lg">
            {rows.length} {rows.length === 1 ? "pool" : "pools"} ready
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {rows.slice(0, 10).map((row, i) => (
              <li key={i} className="ring-line rounded-sm px-3 py-2 text-sm ring-1">
                <p className="text-ink font-bold">
                  {[row.first_name, row.last_name].filter(Boolean).join(" ")}
                </p>
                <p className="text-ink-soft truncate text-xs">{row.address}</p>
                <p className="text-ink-faint text-xs">
                  {row.email} · {weekdayName(row.service_weekday) ?? "No service day"} ·{" "}
                  {row.est_duration_minutes} min
                </p>
              </li>
            ))}
          </ul>
          {rows.length > 10 ? (
            <p className="text-ink-faint mt-2 text-xs">…and {rows.length - 10} more.</p>
          ) : null}
        </Card>
      ) : null}

      <FormError>{state.error}</FormError>

      <Button type="submit" disabled={pending || rows.length === 0}>
        {pending
          ? "Importing…"
          : `Import ${rows.length || ""} ${rows.length === 1 ? "pool" : "pools"}`}
      </Button>
    </form>
  );
}
