import { WEEKDAYS } from "@/lib/routing/schedule";

/**
 * Parses a pasted block of pools into rows ready for insert.
 *
 * Pure and dependency-free, like `schedule.ts` and `readings.ts`, and for a
 * sharper reason than usual: a parser that quietly mangles an address is how a
 * tech drives to the wrong house. Every rule here is covered by a test rather
 * than checked by eye on one happy-path paste.
 *
 * Columns, in order:
 *
 *     First name | Last name | Email | Address | Weekday? | Minutes?
 */

export type ParsedPool = {
  first_name: string;
  last_name: string | null;
  email: string;
  address: string;
  service_weekday: number | null;
  est_duration_minutes: number;
};

export type ParseError = {
  /** 1-based, counting every line of what they pasted, so it matches what they see. */
  line: number;
  text: string;
  reason: string;
};

export type ParseResult = { rows: ParsedPool[]; errors: ParseError[] };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_MINUTES = 30;

/** Weekday names and common abbreviations, lowercased, to column index 0–6. */
const WEEKDAY_WORDS = new Map<string, number>(
  WEEKDAYS.flatMap(({ value, name }) => {
    const lower = name.toLowerCase();
    return [
      [lower, value],
      [lower.slice(0, 3), value],
    ] as [string, number][];
  }),
);

/**
 * Splits one line into fields.
 *
 * Tabs win when present: that is what a spreadsheet paste produces, and an
 * address never contains one. Only when there is no tab do we treat commas as
 * separators, and then quoted fields have to be honoured — `900 N 700 W,
 * Provo UT` is one address, not two fields.
 */
export function splitFields(line: string): string[] {
  if (line.includes("\t")) return line.split("\t").map((f) => f.trim());

  const fields: string[] = [];
  let current = "";
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      // A doubled quote inside a quoted field is one literal quote.
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      fields.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current.trim());
  return fields;
}

/** Accepts "Tuesday", "tue", or a bare 0–6. Returns undefined if unrecognised. */
function parseWeekday(raw: string): number | null | undefined {
  const value = raw.trim().toLowerCase();
  if (!value) return null;

  const named = WEEKDAY_WORDS.get(value);
  if (named !== undefined) return named;

  if (/^[0-6]$/.test(value)) return Number(value);
  return undefined;
}

export function parsePools(input: string): ParseResult {
  const rows: ParsedPool[] = [];
  const errors: ParseError[] = [];

  input.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const text = raw.trim();
    if (!text) return;

    const fields = splitFields(raw);
    const [first = "", last = "", email = "", address = "", weekday = "", minutes = ""] = fields;

    // A header row pasted along with the data looks like a pool whose email is
    // the word "email". Skipping it beats reporting an error for something the
    // person did not think of as a row.
    if (first.toLowerCase() === "first name" || email.toLowerCase() === "email") return;

    if (!first) {
      errors.push({ line, text, reason: "No first name" });
      return;
    }
    if (!address) {
      errors.push({ line, text, reason: "No address" });
      return;
    }
    // Required, not optional: the column is `not null`, and a pool whose report
    // silently goes nowhere is worse than one that failed to import.
    if (!EMAIL.test(email)) {
      errors.push({ line, text, reason: email ? `Not an email: ${email}` : "No email" });
      return;
    }

    const parsedWeekday = parseWeekday(weekday);
    if (parsedWeekday === undefined) {
      errors.push({ line, text, reason: `Not a weekday: ${weekday}` });
      return;
    }

    let duration = DEFAULT_MINUTES;
    if (minutes.trim()) {
      const n = Number(minutes.trim());
      if (!Number.isInteger(n) || n <= 0) {
        errors.push({ line, text, reason: `Not a number of minutes: ${minutes}` });
        return;
      }
      duration = n;
    }

    rows.push({
      first_name: first,
      last_name: last || null,
      email: email.toLowerCase(),
      address,
      service_weekday: parsedWeekday,
      est_duration_minutes: duration,
    });
  });

  return { rows, errors };
}
