import { useEffect, useState } from "react";

/**
 * Shared "are the on-screen controls showing?" flag.
 *
 * The bottom dock follows manual taps on a feed card. The action rail stays visible.
 */
const EVENT = "evermind:chrome";

export function setChromeVisible(visible: boolean) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: visible }));
}

export function useChromeVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const onChange = (event: Event) => setVisible(!!(event as CustomEvent).detail);
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);
  return visible;
}
