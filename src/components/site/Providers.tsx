"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

type SiteCtx = {
  /** True once the loading screen has finished (or is disabled). */
  ready: boolean;
  setReady: (v: boolean) => void;
  /** Freeze / release page scrolling (menus, drawers). */
  lock: (locked: boolean) => void;
};

// True once the page has been shown in this visit, so coming back to the home
// page from a project page does not replay the loading screen.
let booted = false;

const Ctx = createContext<SiteCtx>({ ready: true, setReady: () => {}, lock: () => {} });
export const useSite = () => useContext(Ctx);

export function Providers({
  loader,
  smooth,
  children,
}: {
  loader: boolean;
  smooth: boolean;
  children: React.ReactNode;
}) {
  const [ready, setReady] = useState(() => !loader || booted);
  const lenis = useRef<Lenis | null>(null);
  const readyRef = useRef(ready);

  const apply = useCallback((locked: boolean) => {
    document.documentElement.style.overflow = locked ? "hidden" : "";
    if (locked) lenis.current?.stop();
    else lenis.current?.start();
  }, []);

  useEffect(() => {
    if (smooth && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      lenis.current = new Lenis({ autoRaf: true, anchors: true, lerp: 0.09 });
    }
    apply(!readyRef.current);
    // Going back to the top takes long enough to watch (the mascot runs the whole way).
    // Registered after Lenis, so this replaces the quick jump its own link handling starts.
    const toTop = (e: MouseEvent) => {
      if (!lenis.current || !(e.target as Element | null)?.closest?.('a[href="#top"]')) return;
      lenis.current.scrollTo(0, {
        duration: Math.min(3.5, Math.max(1.2, window.scrollY / 3200)),
        easing: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
      });
    };
    window.addEventListener("click", toTop);
    return () => {
      window.removeEventListener("click", toTop);
      lenis.current?.destroy();
      lenis.current = null;
      document.documentElement.style.overflow = "";
    };
  }, [smooth, apply]);

  useEffect(() => {
    readyRef.current = ready;
    if (ready) booted = true;
    apply(!ready);
  }, [ready, apply]);

  const value = useMemo(() => ({ ready, setReady, lock: apply }), [ready, apply]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
