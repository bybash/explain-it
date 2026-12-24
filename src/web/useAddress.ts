import { useEffect, useRef, useState } from "react";
import { route } from "./route.ts";
import { losesEdits } from "./unsaved.ts";

/** An address held back, and how many steps through the tab's history lead to it. */
type Held = { readonly hash: string; readonly steps: number };

/** Where the tab is in its history; the same everywhere in a browser that does not say. */
const place = (): number => window.navigation?.currentEntry?.index ?? 0;

/**
 * The address shown. A new one that would drop changes not saved is held
 * back, `asked` about, until the user stays or leaves; so a link, the back
 * button and a typed address are all asked about. The tab goes back to where
 * it was meanwhile, and on again to leave, so its history stays as it was.
 */
export const useAddress = () => {
  const [hash, setHash] = useState(location.hash);
  const [held, setHeld] = useState<Held>();
  const shown = useRef({ hash, place: place() });
  const leaving = useRef(false);
  useEffect(() => {
    const changed = () => {
      const next = location.hash;
      if (!leaving.current && next !== shown.current.hash && losesEdits(route(next))) {
        const steps = place() - shown.current.place;
        if (steps !== 0) history.go(-steps);
        // An entry replaced, or a browser that does not say: the address alone is put back.
        else history.pushState(null, "", shown.current.hash || "#/");
        return setHeld({ hash: next || "#/", steps });
      }
      leaving.current = false;
      shown.current = { hash: next, place: place() };
      setHash(next);
    };
    addEventListener("hashchange", changed);
    return () => removeEventListener("hashchange", changed);
  }, []);
  return {
    hash,
    asked: held !== undefined,
    stay: () => setHeld(undefined),
    leave: () => {
      if (!held) return;
      setHeld(undefined);
      leaving.current = true;
      if (held.steps !== 0) history.go(held.steps);
      else location.hash = held.hash;
    },
  };
};
