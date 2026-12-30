"use client";
import Link from "next/link";
import { useState } from "react";
import { CommandButton } from "@/components/forms/command-form";
import { Button } from "@/components/ui/button";
import type { State } from "@/lib/domain/types";
import { estimateSchema } from "@/features/production/estimate";
import {
  dailyPurchaseFromTemplate,
  missingTemplateMaterials,
} from "./template-purchase";

export function TemplatePurchaseButton({
  state,
  template,
  label = "Pembelian dari template",
  date,
}: {
  state: State;
  template: unknown;
  label?: string;
  date?: string;
}) {
  let initial: ReturnType<typeof dailyPurchaseFromTemplate>;
  let missing: ReturnType<typeof missingTemplateMaterials>;
  try {
    initial = dailyPurchaseFromTemplate(state, template);
    missing = missingTemplateMaterials(state, template);
  } catch {
    return (
      <Button
        variant="secondary"
        disabled
        title="Lengkapi nama, jumlah dan harga pada kalkulator terlebih dahulu."
      >
        {label}
      </Button>
    );
  }
  if (missing.length)
    return (
      <CommandButton
        key={JSON.stringify(missing)}
        state={state}
        kind="templateMaterials"
        initial={{ lines: missing, templateTitle: initial.templateTitle }}
        label={label}
        variant="secondary"
      />
    );
  return (
    <CommandButton
      key={JSON.stringify([initial, date])}
      state={state}
      kind="purchase"
      initial={date ? { ...initial, date } : initial}
      label={label}
      variant="secondary"
    />
  );
}

export function SavedTemplatePurchase({
  state,
  date,
}: {
  state: State;
  date?: string;
}) {
  const templates = [...state.drafts]
    .reverse()
    .filter(
      (draft) =>
        draft.kind === "productionEstimate" &&
        draft.status === "draft" &&
        estimateSchema.safeParse(draft.payload).success,
    );
  const [selected, setSelected] = useState(templates[0]?.id ?? "");
  const template =
    templates.find((draft) => draft.id === selected) ?? templates[0];
  if (!template)
    return (
      <Link href="/production/calculator" className="button button-secondary">
        Siapkan template harian
      </Link>
    );
  return (
    <div className="template-purchase-control">
      {templates.length > 1 && (
        <select
          aria-label="Template pembelian harian"
          value={template.id}
          onChange={(event) => setSelected(event.target.value)}
        >
          {templates.map((draft) => (
            <option key={draft.id} value={draft.id}>
              {String(draft.payload.title)}
            </option>
          ))}
        </select>
      )}
      <TemplatePurchaseButton
        state={state}
        template={template.payload}
        date={date}
      />
    </div>
  );
}
