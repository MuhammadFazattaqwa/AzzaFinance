"use client";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { MoreHorizontal } from "lucide-react";

const openedEvent = "azza:action-menu-opened";
const MenuContext = createContext<((event: Event) => void) | undefined>(
  undefined,
);
export const useActionMenuFocus = () => useContext(MenuContext);

export function ActionMenu({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false),
    id = useId();
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const otherMenu = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) setOpen(false);
    };
    document.addEventListener(openedEvent, otherMenu);
    return () => document.removeEventListener(openedEvent, otherMenu);
  }, [id]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <MenuContext
      value={(event) => {
        event.preventDefault();
        trigger.current?.focus();
      }}
    >
      <div className="action-menu" data-open={open} ref={root}>
        <button
          type="button"
          ref={trigger}
          className="action-menu-trigger"
          aria-label={label}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            if (!open)
              document.dispatchEvent(
                new CustomEvent(openedEvent, { detail: id }),
              );
            setOpen(!open);
          }}
        >
          <MoreHorizontal size={20} />
        </button>
        <div
          id={id}
          className="action-menu-content"
          role="group"
          aria-label={label}
          hidden={!open}
          onClickCapture={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest("button,a")
            )
              setOpen(false);
          }}
        >
          {children}
        </div>
      </div>
    </MenuContext>
  );
}
