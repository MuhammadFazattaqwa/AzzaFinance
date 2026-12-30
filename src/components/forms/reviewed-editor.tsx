"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActionMenuFocus } from "@/components/ui/action-menu";
import { commandSchema } from "@/lib/domain/validation";
export function EditorButton({
  label,
  variant = "secondary",
  children,
}: {
  label: string;
  variant?: "default" | "secondary" | "ghost";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false),
    router = useRouter(),
    focus = useActionMenuFocus();
  const close = () => {
    setOpen(false);
    router.refresh();
  };
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) router.refresh();
      }}
    >
      <Dialog.Trigger asChild>
        <Button variant={variant}>{label}</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content" onCloseAutoFocus={focus}>
          {open && children(close)}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function useReviewedCommand() {
  const key = useRef(crypto.randomUUID()),
    [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false),
    [error, setError] = useState("");
  const edit = () => {
    setReview(false);
    setError("");
  };
  async function submit(event: FormEvent, raw: Record<string, unknown>) {
    event.preventDefault();
    setError("");
    const parsed = commandSchema.safeParse({ ...raw, key: key.current });
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => i.message).join(" · "));
      setReview(false);
      return;
    }
    if (!review) {
      setReview(true);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/commands", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        }),
        data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Catatan gagal disimpan.");
        setReview(false);
        return;
      }
      setSaved(true);
    } catch {
      setError("Gagal terhubung. Isian tetap tersimpan; coba lagi.");
    } finally {
      setBusy(false);
    }
  }
  return { review, setReview, busy, saved, error, edit, submit };
}
export function ReviewedEditor({
  title,
  description,
  flow,
  onClose,
  onSubmit,
  children,
  summary,
}: {
  title: string;
  description: string;
  flow: ReturnType<typeof useReviewedCommand>;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  children: ReactNode;
  summary: ReactNode;
}) {
  return (
    <>
      <div className="dialog-header">
        <div>
          <Dialog.Title>
            {flow.saved
              ? "Catatan tersimpan"
              : flow.review
                ? "Cek ulang"
                : title}
          </Dialog.Title>
          <Dialog.Description>{description}</Dialog.Description>
        </div>
        <Dialog.Close asChild>
          <button
            type="button"
            className="icon-button"
            aria-label="Tutup"
            disabled={flow.busy}
          >
            <X size={18} />
          </button>
        </Dialog.Close>
      </div>
      {flow.saved ? (
        <div className="payment-success">
          <strong>Tersimpan</strong>
          <p>Data dan riwayat sudah diperbarui.</p>
          <Button onClick={onClose}>Selesai</Button>
        </div>
      ) : (
        <form onSubmit={onSubmit}>
          <div className="dialog-body">
            {flow.error && (
              <div role="alert" className="alert alert-danger">
                {flow.error}
              </div>
            )}
            {flow.review ? summary : children}
          </div>
          <div className="dialog-footer">
            <Button
              type="button"
              variant="secondary"
              disabled={flow.busy}
              onClick={flow.review ? flow.edit : onClose}
            >
              {flow.review ? "Ubah" : "Batal"}
            </Button>
            <Button type="submit" disabled={flow.busy}>
              {flow.busy ? "Menyimpan…" : flow.review ? "Simpan" : "Cek ulang"}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
