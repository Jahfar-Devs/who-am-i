"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { Content } from "@/lib/default-content";
import { EASE } from "./anim";
import { Animator, type Clip } from "./mascot/animate";
import { buildCharacter } from "./mascot/build";
import { useSite } from "./Providers";

const HINT = "Click me for quick navigation";
// Said once each, the first time a section is in view while the character stands still.
const QUIPS: Record<string, string> = {
  about: "That's me. A bit taller in real life.",
  services: "This is what I can build for you.",
  projects: "All shipped. Open one up.",
  experience: "Every release here taught me something.",
  skills: "My toolbox. MERN is home.",
  credentials: "Yes, I did the homework.",
  testimonials: "Their words, not mine.",
  contact: "Say hello. The form is right here.",
};
// What it does to pass the time when nobody is scrolling.
const FIDGETS: Clip[] = ["watch", "sip", "think", "dance"];
const FIDGET_LINES: Partial<Record<Clip, string>> = { sip: "Coffee is a dependency." };
// Moves the visitor can ask for from the quick menu: [clip, button label].
const MOVES: [Clip, string][] = [
  ["flip", "flip"],
  ["wave", "wave"],
  ["spin", "turn"],
  ["dance", "dance"],
  ["jump", "jump"],
  ["kiss", "kiss"],
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// The hint is only spoken the first time the home page is shown in a visit.
let greeted = false;

/**
 * A small 3D version of the site's owner that walks along the bottom of the
 * window, right to left, as the page scrolls down. It somersaults in once the loading screen has
 * finished, waves, and opens a quick menu of page links and moves when clicked.
 */
export default function Mascot({ nav }: { nav: Content["nav"] }) {
  const { ready } = useSite();
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  const streaks = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const anim = useRef<Animator | null>(null);
  const speak = useRef<(text: string, ms?: number) => void>(() => {});
  const openRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [alive, setAlive] = useState(false);
  const [right, setRight] = useState(false);
  const [say, setSay] = useState("");
  const [hearts, setHearts] = useState(0);

  const toggle = (next: boolean) => {
    openRef.current = next;
    setOpen(next);
  };

  const perform = (clip: Clip) => {
    if (!anim.current?.play(clip)) return;
    // The heart leaves as the hand is thrown out.
    if (clip === "kiss") window.setTimeout(() => setHearts((n) => n + 1), 850);
  };

  useEffect(() => {
    if (!ready) return;
    const wrap = box.current!;
    const el = canvas.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas: el, alpha: true, antialias: true });
    } catch {
      // No WebGL: the page works without the character.
      wrap.hidden = true;
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#c8f751";
    const scene = new Scene();
    // Frames the figure with room above it for the somersault.
    const camera = new PerspectiveCamera(26, 1, 0.1, 30);
    camera.position.set(0, 2, 8.2);
    camera.lookAt(0, 1.6, 0);
    scene.add(new HemisphereLight("#ffffff", "#30362f", 1.6));
    const key = new DirectionalLight("#ffffff", 2.4);
    key.position.set(2.5, 4, 5);
    const rim = new DirectionalLight(accent, 3);
    rim.position.set(-3, 2.5, -4);
    scene.add(key, rim);
    const rig = buildCharacter(accent);
    scene.add(rig.root);
    const a = new Animator(rig, Boolean(reduce));
    anim.current = a;

    const fit = () => {
      renderer.setSize(el.clientWidth, el.clientHeight, false);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    fit();
    const sizes = new ResizeObserver(fit);
    sizes.observe(el);

    let talking = false;
    let sayTimer = 0;
    speak.current = (text, ms = 4200) => {
      clearTimeout(sayTimer);
      talking = true;
      setSay(text);
      sayTimer = window.setTimeout(() => {
        talking = false;
        setSay("");
      }, ms);
    };

    // Which section is in the middle of the window, for the quips.
    let section = "";
    const said = new Set<string>();
    const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && (section = e.target.id)), {
      rootMargin: "-45% 0px -50% 0px",
    });
    for (const id of Object.keys(QUIPS)) {
      const target = document.getElementById(id);
      if (target) io.observe(target);
    }

    let pointer: { x: number; y: number } | null = null;
    let lastInput = -1; // time of the last pointer, key or scroll input; set on the first frame
    const wake = () => (lastInput = performance.now());
    const move = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      wake();
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake);

    let landed = false;
    const arrive = () => {
      landed = true;
      setAlive(true);
      if (!greeted) speak.current(HINT, 6000);
      greeted = true;
    };
    a.onEnd = (clip) => {
      if (clip !== "enter") return;
      arrive();
      a.play("wave");
    };
    // Wait for the loading screen to lift before jumping in.
    const enter = window.setTimeout(() => (reduce ? arrive() : a.play("enter")), 900);

    let raf = 0;
    let last = 0;
    let cx = NaN; // centre of the character, in px from the left of the window
    let lastY = window.scrollY;
    let heading = 1;
    let walkHold = 0;
    let idle = 0;
    let fidgetIn = 7;
    let asleep = false;
    let cheered = false;
    let onRight = false;
    let sprint = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? clamp((now - last) / 1000, 0, 0.05) : 0;
      last = now;
      if (lastInput < 0) lastInput = now;

      // Scroll position maps to a spot along the bottom edge. It starts on the right,
      // clear of the hero buttons, and walks left as the page scrolls down.
      const vw = window.innerWidth;
      const w = wrap.offsetWidth;
      const range = document.documentElement.scrollHeight - window.innerHeight;
      const progress = range > 0 ? clamp(window.scrollY / range, 0, 1) : 0;
      const min = w * 0.24;
      const max = vw - min;
      // With reduced motion it stays put, beside the back-to-top button.
      const target = reduce ? max - (vw >= 768 ? 76 : 0) : max - (max - min) * progress;
      if (Number.isNaN(cx)) cx = target;
      const before = cx;
      cx += (target - cx) * (1 - Math.exp(-dt * 7));
      if (Math.abs(target - cx) < 0.4) cx = target;
      wrap.style.transform = `translate3d(${cx - w / 2}px,0,0)`;

      const delta = window.scrollY - lastY;
      lastY = window.scrollY;
      if (Math.abs(delta) > 0.5) {
        heading = -Math.sign(delta);
        walkHold = 0.18;
        wake();
      } else walkHold -= dt;
      const gap = target - cx;
      const dir = reduce ? 0 : Math.abs(gap) > 2 ? Math.sign(gap) : walkHold > 0 ? heading : 0;

      // Fast scrolling turns the walk into a sprint, with speed lines trailing behind.
      const run = dir !== 0 && dt > 0 ? clamp((Math.abs(delta) / dt - 900) / 2500, 0, 1) : 0;
      sprint += (run - sprint) * (1 - Math.exp(-dt * 8));
      streaks.current!.style.opacity = String(clamp((sprint - 0.45) * 2.5, 0, 1));
      if (dir !== 0) streaks.current!.style.transform = `scaleX(${dir})`;
      // Whatever it was saying is left behind once it is running flat out.
      if (sprint > 0.6 && talking) {
        clearTimeout(sayTimer);
        talking = false;
        setSay("");
      }

      a.update(dt, {
        dir,
        // Legs keep pace with the ground covered, capped so a sprint stays readable.
        step: Math.min(dt * 3.4, Math.max(Math.abs(cx - before) / (w * 0.21), Math.abs(delta) / 420)),
        run: sprint,
        lookX: pointer ? clamp((pointer.x - cx) / 420, -1, 1) : 0,
        lookY: pointer ? clamp((pointer.y - (window.innerHeight - wrap.offsetHeight / 2)) / 320, -1, 1) : 0,
        open: openRef.current,
        asleep,
      });
      const lift = Math.min(1, a.lift / 1.5);
      ground.current!.style.opacity = landed || a.busy ? String(1 - lift * 0.7) : "0";
      ground.current!.style.transform = `translateX(-50%) scale(${1 - lift * 0.5})`;
      renderer.render(scene, camera);

      if (cx > vw / 2 !== onRight) {
        onRight = !onRight;
        setRight(onRight);
      }
      if (!landed) return;

      if (dir !== 0 || openRef.current || a.busy) idle = 0;
      else idle += dt;

      // Dozes off when the visitor has been away for a while.
      const sleepy = !reduce && !openRef.current && now - lastInput > 45000;
      if (sleepy && !asleep) speak.current("z z z", 6000);
      if (!sleepy && asleep) a.play("hop");
      asleep = sleepy;
      if (asleep) return;

      if (idle > 0.6 && !talking) {
        if (progress > 0.985 && !cheered) {
          cheered = true;
          a.play("cheer");
          speak.current("You scrolled it all. Let's talk?");
        } else if (QUIPS[section] && !said.has(section)) {
          said.add(section);
          speak.current(QUIPS[section]);
        }
      }
      if (idle > fidgetIn) {
        const clip = FIDGETS[Math.floor(Math.random() * FIDGETS.length)];
        fidgetIn = 7 + Math.random() * 6;
        const line = FIDGET_LINES[clip];
        if (a.play(clip) && line && !talking && !said.has(clip)) {
          said.add(clip);
          speak.current(line, 3000);
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(enter);
      clearTimeout(sayTimer);
      sizes.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      anim.current = null;
      rig.dispose();
      renderer.dispose();
    };
  }, [ready, reduce]);

  // An open menu closes on Escape, on a click elsewhere, or once the page has scrolled away.
  useEffect(() => {
    if (!open) return;
    const startY = window.scrollY;
    const close = () => {
      openRef.current = false;
      setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      button.current?.focus();
    };
    const down = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close();
    const scroll = () => Math.abs(window.scrollY - startY) > 80 && close();
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", down);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("scroll", scroll);
    };
  }, [open]);

  // Bubble and menu open toward the middle of the window, whichever side the character is on.
  const side = right ? "right-1/2 -mr-6 origin-bottom-right sm:-mr-9" : "left-1/2 -ml-6 origin-bottom-left sm:-ml-9";
  const item = "flex min-h-11 sm:min-h-10 items-center justify-between rounded-xl px-3 text-soft transition-colors hover:bg-raise hover:text-fg";

  return (
    <div ref={box} className="pointer-events-none fixed bottom-0 left-0 z-30 h-[196px] w-[160px] will-change-transform sm:h-[270px] sm:w-[220px]">
      <div ref={ground} aria-hidden="true" className="absolute bottom-[4%] left-1/2 h-[5%] w-[38%] rounded-[50%] bg-black/70 opacity-0 blur-[5px]" />
      <canvas
        ref={canvas}
        aria-hidden="true"
        className="absolute inset-0 z-10 h-full w-full"
        // The accent outline keeps the black outfit readable on the dark page.
        style={{ filter: "drop-shadow(0 0 1px var(--accent)) drop-shadow(0 0 12px color-mix(in srgb, var(--accent) 28%, transparent))" }}
      />

      {/* Speed lines, shown behind the character while it sprints. */}
      <div ref={streaks} aria-hidden="true" className="absolute bottom-[14%] left-1/2 h-[30%] w-0 opacity-0">
        <span className="absolute right-[26px] top-[8%] h-0.5 w-9 rounded-full bg-accent sm:right-9" />
        <span className="absolute right-[34px] top-[46%] h-0.5 w-6 rounded-full bg-accent/70 sm:right-12" />
        <span className="absolute right-[24px] top-[84%] h-0.5 w-8 rounded-full bg-accent/50 sm:right-8" />
      </div>

      {hearts > 0 && (
        <motion.span
          key={hearts}
          aria-hidden="true"
          className="absolute bottom-[50%] left-1/2 z-20 -ml-2 text-2xl leading-none text-accent"
          initial={{ opacity: 0, y: 0, x: 0, scale: 0.4 }}
          animate={{ opacity: [0, 1, 1, 0], y: -110, x: right ? -34 : 34, scale: 1.3 }}
          transition={{ duration: 1.6, ease: "easeOut" }}
        >
          ♥
        </motion.span>
      )}

      {alive && (
        <button
          ref={button}
          type="button"
          aria-label={open ? "Close quick navigation" : "Open quick navigation"}
          aria-expanded={open}
          aria-controls="mascot-menu"
          className="pointer-events-auto absolute bottom-[5%] left-1/2 z-20 h-[57%] w-[40%] -translate-x-1/2 cursor-pointer rounded-[40%]"
          onClick={() => toggle(!open)}
          onPointerEnter={(e) => e.pointerType === "mouse" && !open && anim.current?.play("hop")}
        />
      )}

      <AnimatePresence>
        {say && !open && (
          <motion.div
            key={say}
            aria-hidden="true"
            className={`absolute bottom-[66%] ${side} z-20 w-max max-w-[200px] rounded-2xl border border-line2 bg-panel px-3.5 py-2.5 font-mono text-[12px] leading-snug text-fg shadow-lg`}
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            {say}
            <span className={`absolute -bottom-[5px] ${right ? "right-5 sm:right-7" : "left-5 sm:left-7"} h-2.5 w-2.5 rotate-45 border-b border-r border-line2 bg-panel`} />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.nav
            id="mascot-menu"
            aria-label="Quick navigation"
            className={`pointer-events-auto absolute bottom-[66%] ${side} max-h-[calc(100svh-220px)] w-[212px] sm:max-h-[calc(100svh-270px)] overflow-y-auto rounded-2xl border border-line2 bg-panel/95 p-1.5 font-mono text-[13px] shadow-2xl backdrop-blur-md`}
            initial={{ opacity: 0, y: 10, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            <p className="label px-3 pb-1.5 pt-2 !text-[11px]">Quick nav</p>
            {nav.links.map((l) => (
              <a key={l.href + l.label} href={l.href} className={item} onClick={() => toggle(false)}>
                {l.label}
                <span aria-hidden="true" className="text-accent">
                  →
                </span>
              </a>
            ))}
            <a href="#top" className={item} onClick={() => toggle(false)}>
              top
              <span aria-hidden="true" className="text-accent">
                ↑
              </span>
            </a>
            {!reduce && (
              <>
                <p className="label mt-1.5 border-t border-line px-3 pb-1.5 pt-3 !text-[11px]">Moves</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {MOVES.map(([clip, label]) => (
                    <button
                      key={clip}
                      type="button"
                      className="min-h-10 cursor-pointer rounded-xl border border-line text-soft transition-colors hover:border-accent hover:text-accent"
                      onClick={() => perform(clip)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
            {nav.ctaLabel && (
              <a href={nav.ctaHref} className="btn btn-accent mt-1.5 !min-h-11 w-full text-sm" onClick={() => toggle(false)}>
                {nav.ctaLabel}
              </a>
            )}
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}
