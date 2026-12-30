"use client";
import Link from "next/link";
import { useState } from "react";
import { CommandButton } from "@/components/forms/command-form";
import { Button } from "@/components/ui/button";
import type { State } from "@/lib/domain/types";
import { estimateSchema } from "@/features/production/estimate";
import {
  replenishmentFromTemplate,
  missingTemplateMaterials,
} from "./template-purchase";

export function TemplatePurchaseButton({
  state,
  template,
  label = "Pembelian dari template",
}: {
  state: State;
  template: unknown;
  label?: string;
}) {
  let initial: ReturnType<typeof replenishmentFromTemplate>;
  let missing: ReturnType<typeof missingTemplateMaterials>;
  try {
    initial = replenishmentFromTemplate(state, template);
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
      key={JSON.stringify(initial)}
      state={state}
      kind="purchase"
      initial={initial}
      label={label}
      variant="secondary"
    />
  );
}

export function SavedTemplatePurchase({ state }: { state: State }) {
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
      <TemplatePurchaseButton state={state} template={template.payload} />
    </div>
  );
}
