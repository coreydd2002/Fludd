/**
 * Prints the numbers a validated-learning cycle needs, per company.
 *
 *   npm run metrics
 *   npm run metrics -- --days 14
 *
 * Cycle 2 collected every metric in its table by asking four testers. That
 * does not scale past a handful of people and it cannot say why a number came
 * out the way it did. app_events has been recording since 2026-11-13, so these
 * are counted rather than reported.
 *
 * Uses the service role key, so it sees every company regardless of RLS.
 * Nothing is written and no key is printed.
 */

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.\n" +
      "Run this with: npm run metrics",
  );
  process.exit(1);
}

const daysFlag = process.argv.indexOf("--days");
const DAYS = daysFlag > -1 ? Number(process.argv[daysFlag + 1]) : 30;
const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const [companies, techs, customers, events, invites] = await Promise.all([
  supabase.from("companies").select("id, business_name"),
  supabase.from("techs").select("id, company_id, display_name, role, active"),
  supabase.from("customers").select("company_id, assigned_tech_id, service_weekday, archived"),
  supabase
    .from("app_events")
    .select("company_id, tech_id, name, created_at")
    .gte("created_at", since),
  supabase.from("invites").select("company_id, accepted_at"),
]);

for (const [label, result] of [
  ["companies", companies],
  ["techs", techs],
  ["customers", customers],
  ["app_events", events],
  ["invites", invites],
]) {
  if (result.error) {
    console.error(`Could not read ${label}: ${result.error.message}`);
    process.exit(1);
  }
}

console.log(`\nFludd metrics — last ${DAYS} days (since ${since.slice(0, 10)})`);
console.log(`${new URL(url).host}\n`);

const count = (rows, name) => rows.filter((e) => e.name === name).length;

for (const company of companies.data) {
  const people = techs.data.filter((t) => t.company_id === company.id);
  const owners = people.filter((p) => p.role === "owner");
  const pools = customers.data.filter((c) => c.company_id === company.id && !c.archived);
  const mine = events.data.filter((e) => e.company_id === company.id);
  const sent = invites.data.filter((i) => i.company_id === company.id);

  const started = count(mine, "visit_started");
  const completed = count(mine, "visit_completed");
  const ownerIds = new Set(owners.map((o) => o.id));
  const delegated = pools.filter((p) => p.assigned_tech_id && !ownerIds.has(p.assigned_tech_id));

  console.log(
    `── ${company.business_name ?? "(unnamed)"} ${"─".repeat(Math.max(0, 46 - (company.business_name?.length ?? 9)))}`,
  );

  // Days opened, per person. The closest measured stand-in for "would you use
  // this daily", which every previous cycle could only ask about.
  const opened = mine.filter((e) => e.name === "today_viewed");
  if (people.length === 0) {
    console.log("   (no people)");
  }
  for (const person of people) {
    const days = new Set(
      opened.filter((e) => e.tech_id === person.id).map((e) => e.created_at.slice(0, 10)),
    );
    const flag = person.active ? "" : "  (access off)";
    console.log(
      `   ${person.display_name.padEnd(18)} ${String(days.size).padStart(3)} days opened   ${person.role}${flag}`,
    );
  }

  console.log(`   ${"people (active)".padEnd(34)} ${people.filter((p) => p.active).length}`);
  console.log(`   ${"pools".padEnd(34)} ${pools.length}`);
  console.log(
    `   ${"pools with a service day".padEnd(34)} ${pools.filter((p) => p.service_weekday !== null).length}`,
  );
  // Whether teams is used, not merely present — the question this cycle exists
  // to answer.
  console.log(`   ${"pools assigned to a non-owner".padEnd(34)} ${delegated.length}`);
  console.log(
    `   ${"invites sent / accepted".padEnd(34)} ${sent.length} / ${sent.filter((i) => i.accepted_at).length}`,
  );
  console.log(`   ${"visits started / completed".padEnd(34)} ${started} / ${completed}`);
  console.log(
    `   ${"completion rate".padEnd(34)} ${started ? `${Math.round((completed / started) * 100)}%` : "—"}`,
  );
  // The trust signal: falling means the saved order is no longer being fought.
  console.log(`   ${"manual reorders".padEnd(34)} ${count(mine, "route_reordered")}`);
  console.log("");
}

console.log(`${companies.data.length} companies, ${events.data.length} events in window.\n`);
