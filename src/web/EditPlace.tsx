import { createContext, type ReactNode, useContext } from "react";
import { createPortal } from "react-dom";

/** Where the open gate's editing goes: the Edit tab of the panel beside the picture. */
export const EditPlace = createContext<HTMLElement | null>(null);

/**
 * Puts a gate's editing in the Edit tab, while its picture stays in the
 * middle of the page: one component holds what both show.
 */
export const InEditTab = ({ children }: { children: ReactNode }) => {
  const place = useContext(EditPlace);
  return place && createPortal(children, place);
};

/** The Edit tab's content over its Save, which stays in sight as the content scrolls. */
export const EditBody = ({ children, footer }: { children: ReactNode; footer: ReactNode }) => (
  <>
    <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-line border-t p-3">
      {footer}
    </div>
  </>
);
