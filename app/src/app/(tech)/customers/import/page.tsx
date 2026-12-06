import Link from "next/link";

import { Eyebrow } from "@/components/ui";
import { requireTech } from "@/lib/auth";

import { ImportForm } from "./ImportForm";

export const metadata = { title: "Import pools" };

export default async function ImportPage() {
  const { company } = await requireTech();

  return (
    <>
      <div>
        <Eyebrow>{company.business_name}</Eyebrow>
        <h1 className="mt-1 text-2xl">Import pools</h1>
      </div>

      <div className="mt-5">
        <ImportForm />
      </div>

      <p className="text-ink-faint mt-8 text-center text-xs">
        <Link href="/customers" className="underline">
          Back to all pools
        </Link>
      </p>
    </>
  );
}
