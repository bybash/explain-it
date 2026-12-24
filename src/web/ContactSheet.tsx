import type { CheckReport } from "../schema/checks.ts";
import { contactSheetUrl } from "./api.ts";
import { HINT } from "./ui.tsx";

/**
 * The checks' contact sheet: one still per beat at its midpoint, the beats
 * with warnings outlined in red. The small sheet is shown; a click opens the
 * full-size one.
 */
export const ContactSheet = ({ slug, report }: { slug: string; report: CheckReport }) => {
  const sheet = (file: string) => contactSheetUrl(slug, file, report.checkedAt);
  return (
    <section className="mt-6" aria-label="Contact sheet">
      <h3 className="font-semibold text-lg">Contact sheet</h3>
      {report.contactSheet ? (
        <>
          <p className={HINT}>Every beat at once. A click opens it full size in a new tab.</p>
          <a
            href={sheet(report.contactSheet.full)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 block"
          >
            <img
              src={sheet(report.contactSheet.small)}
              alt="The contact sheet: a still of every beat, those with warnings outlined in red"
              className="w-full rounded-box border border-line"
            />
          </a>
        </>
      ) : (
        <p className={HINT}>These checks drew no contact sheet: the layout checks were skipped.</p>
      )}
    </section>
  );
};
