import { useEffect, useRef } from "react";

/** Asks before changes not saved are dropped. A modal dialog: Esc stays, as the button does. */
export const LeaveDialog = ({ stay, leave }: { stay: () => void; leave: () => void }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // Opened once: React's development mode runs this twice.
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      onClose={stay}
      aria-labelledby="leave-title"
      className="m-auto w-[min(420px,calc(100vw-32px))] rounded-card border border-line bg-surface p-6 text-ink backdrop:bg-black/40"
    >
      <h2 id="leave-title" className="font-semibold text-lg">
        Leave without saving?
      </h2>
      <p className="mt-1 text-muted">
        You have changes here that are not saved. Leaving drops them.
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-secondary" onClick={leave}>
          Leave without saving
        </button>
        {/* Not by closing the dialog: its event comes late, and could answer the next question. */}
        <button type="button" className="btn" onClick={stay}>
          Keep editing
        </button>
      </div>
    </dialog>
  );
};
