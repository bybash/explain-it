import { type ReactNode, useEffect, useId, useRef } from "react";

/** A modal dialog, open as long as it is in the page. Esc closes it. */
export const Dialog = ({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  /** What had the focus before. */
  const opener = useRef<Element | null>(null);
  const id = useId();
  useEffect(() => {
    // Opened once: React's development mode runs this twice.
    if (!dialog.current?.open) {
      opener.current = document.activeElement;
      dialog.current?.showModal();
    }
    // The browser gives the focus back only to a dialog closed before it is taken away.
    return () => {
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      onClose={close}
      aria-labelledby={id}
      className="m-auto w-[min(420px,calc(100vw-32px))] rounded-card border border-line bg-surface p-6 text-ink backdrop:bg-black/40"
    >
      <h2 id={id} className="font-semibold text-lg">
        {title}
      </h2>
      {children}
    </dialog>
  );
};
