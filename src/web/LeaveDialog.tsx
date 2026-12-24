import { Dialog } from "./Dialog.tsx";

/** Asks before changes not saved are dropped. Esc stays, as the button does. */
export const LeaveDialog = ({ stay, leave }: { stay: () => void; leave: () => void }) => (
  <Dialog title="Leave without saving?" close={stay}>
    <p className="mt-1 text-muted">You have changes here that are not saved. Leaving drops them.</p>
    <div className="mt-6 flex flex-wrap justify-end gap-2">
      <button type="button" className="btn btn-secondary" onClick={leave}>
        Leave without saving
      </button>
      {/* Not by closing the dialog: its event comes late, and could answer the next question. */}
      <button type="button" className="btn" onClick={stay}>
        Keep editing
      </button>
    </div>
  </Dialog>
);
