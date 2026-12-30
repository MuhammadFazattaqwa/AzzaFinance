"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActionMenuFocus } from "@/components/ui/action-menu";
import type { State, RecurringRule } from "@/lib/domain/types";
import { RuleEditor } from "./rule-editor";

export function RuleButton({
  state,
  initial = {},
  label,
  variant = "default",
}: {
  state: State;
  initial?: Partial<RecurringRule>;
  label: string;
  variant?: "default" | "secondary" | "ghost" | "destructive";
}) {
  const [open, setOpen] = useState(false),
    router = useRouter();
  const restoreMenuFocus = useActionMenuFocus();
  const close = () => {
    setOpen(false);
    router.refresh();
  };
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => (value ? setOpen(true) : close())}
    >
      <Dialog.Trigger asChild>
        <Button variant={variant}>
          {!initial.id && <Plus size={16} />} {label}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          onCloseAutoFocus={restoreMenuFocus}
          className="dialog-content rule-dialog"
          aria-describedby="rule-description"
        >
          {open && (
            <RuleEditor
              state={state}
              initial={
                state.recurringRules.find((r) => r.id === initial.id) ?? initial
              }
              onClose={close}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
