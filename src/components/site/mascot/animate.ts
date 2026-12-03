import { HIP, LEG, type Rig } from "./build";

/**
 * Every value the animator drives, in radians unless noted. Suffix L/R is the
 * character's left/right. Bending a limb forward is a negative x rotation.
 */
const REST = {
  yaw: 0, // which way the whole body faces; 0 is toward the viewer
  y: 0, // lift off the ground, in model units
  flip: 0,
  spin: 0, // a full turn on the spot, added to yaw
  pitch: 0,
  roll: 0,
  sq: 0, // squash on landing, 0..1
  spX: 0,
  spY: 0,
  spZ: 0,
  hdX: 0,
  hdY: 0,
  hdZ: 0,
  aLx: 0,
  aLy: 0,
  aLz: 0.14,
  eLx: -0.2,
  eLz: 0,
  aRx: 0,
  aRy: 0,
  aRz: -0.14,
  eRx: -0.2,
  eRz: 0,
  lLx: 0,
  lLz: 0.03,
  kL: 0,
  fL: 0,
  lRx: 0,
  lRz: -0.03,
  kR: 0,
  fR: 0,
  blink: 0, // 0 open .. 1 closed
  lookX: 0, // eyes, -1..1
  lookY: 0,
  mouth: 0.25, // 0 closed .. 1 wide
  brow: 0, // 0 relaxed .. 1 raised
  mug: 0, // 1 shows the coffee mug
};

type Pose = typeof REST;
type Key = keyof Pose;
const KEYS = Object.keys(REST) as Key[];
// Driven exactly; everything else eases toward its target so poses blend.
const SNAP = new Set<Key>(["y", "flip", "spin", "sq", "blink", "mug"]);

export type Clip = "enter" | "flip" | "jump" | "spin" | "wave" | "kiss" | "cheer" | "hop" | "watch" | "sip" | "think" | "dance";

const DURATION: Record<Clip, number> = {
  enter: 1.3,
  flip: 1.32,
  jump: 1.15,
  spin: 1.5,
  wave: 2.6,
  kiss: 2.4,
  cheer: 1.5,
  hop: 0.45,
  watch: 2.8,
  sip: 3.2,
  think: 3.4,
  dance: 3.3,
};
/** Clips that leave the ground: they always play to the end. */
const AIRBORNE = new Set<Clip>(["enter", "flip", "jump", "cheer", "hop"]);

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (u: number) => u * u * (3 - 2 * u);
/** 0 before `a`, 1 after `b`, linear between. */
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
/** Rises to 1 over `edge` seconds, holds, and falls back to 0 by the end of the clip. */
const hold = (t: number, dur: number, edge = 0.35) => smooth(Math.min(span(t, 0, edge), 1 - span(t, dur - edge, dur)));

/** Bend both knees by `a`, keeping the feet flat on the ground. */
function crouch(p: Pose, a: number) {
  p.lLx = p.lRx = -a;
  p.kL = p.kR = 2 * a;
  p.fL = p.fR = -a;
  p.y -= LEG * (1 - Math.cos(a));
}

/** Knees to chest, arms wrapped: the shape of a somersault. */
function tuck(p: Pose, k: number) {
  p.lLx = p.lRx = -1.35 * k;
  p.kL = p.kR = 2 * k;
  p.aLx = p.aRx = -1 * k;
  p.eLx = p.eRx = -1.3 * k;
  p.spX = 0.35 * k;
  p.hdX = 0.2 * k;
}

function land(p: Pose, v: number) {
  const s = Math.sin(Math.PI * v);
  crouch(p, 0.6 * s);
  p.sq = 0.1 * s;
  p.aLz = 0.14 + 0.8 * s;
  p.aRz = -0.14 - 0.8 * s;
}

const CLIPS: Record<Clip, (t: number, p: Pose) => void> = {
  // Jumps in from below the screen edge with a back somersault.
  enter(t, p) {
    const air = 0.95;
    if (t < air) {
      const u = t / air;
      p.y = -2.8 + 11.94 * u - 9.14 * u * u;
      p.flip = -TAU * smooth(span(u, 0.12, 0.88));
      tuck(p, Math.sin(Math.PI * span(u, 0.1, 0.9)));
    } else land(p, span(t, air, DURATION.enter));
  },
  flip(t, p) {
    const a = 0.28;
    const b = 1;
    if (t < a) {
      const s = smooth(t / a);
      crouch(p, 0.7 * s);
      p.aLx = p.aRx = 0.7 * s;
      p.sq = 0.06 * s;
    } else if (t < b) {
      const u = (t - a) / (b - a);
      p.y = 1.3 * 4 * u * (1 - u);
      p.flip = -TAU * smooth(span(u, 0.05, 0.95));
      tuck(p, Math.sin(Math.PI * span(u, 0.05, 0.95)));
    } else land(p, span(t, b, DURATION.flip));
  },
  // Star jump: arms and legs out at the top.
  jump(t, p) {
    const a = 0.25;
    const b = 0.85;
    if (t < a) {
      const s = smooth(t / a);
      crouch(p, 0.65 * s);
      p.aLx = p.aRx = 0.5 * s;
      p.sq = 0.06 * s;
    } else if (t < b) {
      const u = (t - a) / (b - a);
      const k = Math.sin(Math.PI * u);
      p.y = 0.85 * 4 * u * (1 - u);
      p.aLz = 0.14 + 2.3 * k;
      p.aRz = -0.14 - 2.3 * k;
      p.eLx = p.eRx = -0.2 * (1 - k);
      p.lLz = 0.03 + 0.45 * k;
      p.lRz = -0.03 - 0.45 * k;
      p.mouth = 0.25 + 0.75 * k;
      p.brow = k;
    } else land(p, span(t, b, DURATION.jump));
  },
  // Turns all the way round on the spot.
  spin(t, p) {
    const u = t / DURATION.spin;
    const k = hold(t, DURATION.spin, 0.3);
    p.spin = TAU * smooth(u);
    p.y = Math.sin(Math.PI * u) * 0.08;
    p.aLz = 0.14 + 0.9 * k;
    p.aRz = -0.14 - 0.9 * k;
    p.hdY = 0;
    p.mouth = 0.25 + 0.5 * k;
  },
  // Flying kiss: hand to the lips, then thrown out toward the viewer.
  kiss(t, p) {
    const lips = smooth(Math.min(span(t, 0, 0.4), 1 - span(t, 0.75, 1.05)));
    const blow = smooth(Math.min(span(t, 0.8, 1.15), 1 - span(t, DURATION.kiss - 0.5, DURATION.kiss)));
    p.aRx = -1.9 * lips - 1.35 * blow;
    p.aRy = 0.9 * lips;
    p.aRz = -0.14 - 0.75 * blow;
    p.eRx = -0.2 - 0.4 * lips + 0.15 * blow;
    p.blink = lips > 0.5 ? 1 : 0;
    p.mouth = 0.25 * (1 - lips) + 0.6 * blow;
    p.brow = 0.6 * blow;
    p.hdZ = -0.1 * blow;
    p.hdX = -0.08 * blow;
    p.pitch = 0.06 * blow;
  },
  wave(t, p) {
    const k = hold(t, DURATION.wave);
    p.aRz = -0.14 - 2.15 * k;
    p.eRx = -0.2 * (1 - k);
    p.eRz = k * (-0.35 + Math.sin(t * 10) * 0.45);
    p.hdZ = -0.1 * k;
    p.spZ = 0.05 * k;
    p.y = Math.abs(Math.sin(t * 5)) * 0.03 * k;
    p.mouth = 0.25 + 0.65 * k;
    p.brow = 0.6 * k;
  },
  cheer(t, p) {
    const k = hold(t, DURATION.cheer, 0.2);
    const hop = Math.abs(Math.sin((t / DURATION.cheer) * TAU));
    p.y = hop * 0.36;
    p.aLz = 0.14 + 2.5 * k;
    p.aRz = -0.14 - 2.5 * k;
    p.eLx = p.eRx = -0.2 * (1 - k);
    p.lLx = p.lRx = -0.5 * hop * k;
    p.kL = p.kR = 0.9 * hop * k;
    p.hdX = -0.2 * k;
    p.mouth = 0.25 + 0.75 * k;
    p.brow = k;
  },
  hop(t, p) {
    const s = Math.sin(Math.PI * (t / DURATION.hop));
    p.y = 0.2 * s;
    p.aLz = 0.14 + 0.5 * s;
    p.aRz = -0.14 - 0.5 * s;
    p.brow = s;
  },
  // Checks the watch on the left wrist.
  watch(t, p) {
    const k = hold(t, DURATION.watch);
    p.aLx = -0.75 * k;
    p.aLy = -1.1 * k;
    p.eLx = -0.2 - 1.5 * k;
    p.hdX = 0.4 * k;
    p.hdY = 0.25 * k;
    p.lookX = 0.5 * k;
    p.lookY = 0.8 * k;
    p.brow = 0.7 * span(t, 1.4, 1.7) * k;
  },
  // Holds the mug, takes a sip, lowers it.
  sip(t, p) {
    const k = hold(t, DURATION.sip, 0.4);
    const drink = smooth(Math.min(span(t, 0.9, 1.3), 1 - span(t, 2.1, 2.5)));
    p.mug = t > 0.15 && t < DURATION.sip - 0.15 ? 1 : 0;
    p.aRx = (-0.35 - 1.55 * drink) * k;
    p.aRy = 0.9 * drink * k;
    p.eRx = -0.2 - (1.15 - 0.75 * drink) * k;
    p.hdX = -0.16 * drink;
    p.mouth = 0.25 * (1 - drink);
    p.blink = drink > 0.6 ? 1 : 0;
  },
  // Hand on chin, eyes up, weight on one leg.
  think(t, p) {
    const k = hold(t, DURATION.think);
    p.aRx = -1.6 * k;
    p.aRy = 0.9 * k;
    p.eRx = -0.2 - k;
    p.aLx = -0.35 * k;
    p.aLy = -1.2 * k;
    p.eLx = -0.2 - 1.3 * k;
    p.hdZ = 0.12 * k;
    p.hdX = -0.1 * k;
    p.lookX = 0.6 * k;
    p.lookY = -0.8 * k;
    p.roll = 0.04 * k;
    p.mouth = 0.25 * (1 - k);
    p.brow = 0.5 * k;
  },
  dance(t, p) {
    const k = hold(t, DURATION.dance);
    const beat = t * TAU * 1.9;
    const s = Math.sin(beat);
    p.roll = s * 0.1 * k;
    p.y = Math.abs(s) * 0.05 * k;
    p.yaw = Math.sin(beat / 2) * 0.4 * k;
    p.aLz = 0.14 + (0.8 + s * 0.5) * k;
    p.aRz = -0.14 - (0.8 - s * 0.5) * k;
    p.eLx = p.eRx = -0.2 - k;
    p.kL = Math.max(0, s) * 0.5 * k;
    p.kR = Math.max(0, -s) * 0.5 * k;
    p.lLx = -p.kL / 2;
    p.lRx = -p.kR / 2;
    p.hdZ = -s * 0.12 * k;
    p.mouth = 0.25 + 0.5 * k;
  },
};

/** A walk cycle that grows into a sprint as `run` goes from 0 to 1. */
function walk(p: Pose, phase: number, dir: number, run: number) {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const stride = 0.55 + 0.45 * run;
  p.yaw = dir * (1.1 + 0.3 * run);
  p.lLx = -s * stride;
  p.lRx = s * stride;
  // A knee bends while its foot is swinging forward; high knees at a sprint.
  p.kL = 0.12 + (0.75 + 0.75 * run) * Math.max(0, c);
  p.kR = 0.12 + (0.75 + 0.75 * run) * Math.max(0, -c);
  p.aLx = s * (0.5 + 0.6 * run);
  p.aRx = -s * (0.5 + 0.6 * run);
  p.eLx = p.eRx = -0.45 - 1.1 * run;
  // Sinks as the legs spread, and leaves the ground twice a cycle when running.
  p.y = -LEG * (1 - Math.cos(stride * s)) * 0.8 + Math.abs(c) * 0.09 * run;
  p.pitch = 0.07 + 0.3 * run;
  p.spY = s * (0.14 + 0.1 * run);
  // Face turned toward the viewer at a walk, eyes on the road at a sprint.
  p.hdY = -dir * (0.5 - 0.3 * run);
  p.hdX = -0.2 * run;
  p.lookX = -dir * 0.6 * (1 - run);
  p.mouth = 0.35 + 0.5 * run;
  p.brow = 0.6 * run;
}

export type Input = {
  /** -1 walking left, 1 walking right, 0 standing. */
  dir: number;
  /** Fraction of a walk cycle to advance this frame. */
  step: number;
  /** 0 walking .. 1 running. */
  run: number;
  /** Where the pointer is relative to the character, -1..1. */
  lookX: number;
  lookY: number;
  /** The quick menu is open: point up at it. */
  open: boolean;
  asleep: boolean;
};

export class Animator {
  /** Called when a clip plays to its end. */
  onEnd?: (clip: Clip) => void;
  private cur: Pose = { ...REST };
  private clip: Clip | null = null;
  private t = 0;
  private time = 0;
  private phase = 0;
  private blinkAt = 2;

  /** `still` (reduced motion) holds a standing pose and only reacts to the menu. */
  constructor(
    private rig: Rig,
    private still: boolean,
  ) {
    rig.root.visible = still;
  }

  get busy() {
    return this.clip !== null;
  }

  /** Height off the ground, for the shadow. */
  get lift() {
    return Math.max(0, this.cur.y);
  }

  play(clip: Clip) {
    if (this.still || (this.clip && AIRBORNE.has(this.clip))) return false;
    this.clip = clip;
    this.t = 0;
    this.rig.root.visible = true;
    return true;
  }

  update(dt: number, s: Input) {
    this.time += dt;
    const live = this.still ? 0 : 1;
    const p: Pose = { ...REST };

    if (s.dir !== 0) {
      if (this.clip && !AIRBORNE.has(this.clip)) this.clip = null;
      this.phase += s.step * TAU;
      walk(p, this.phase, s.dir, s.run);
    } else if (s.asleep) {
      p.hdX = 0.5;
      p.hdZ = 0.12;
      p.spX = 0.1;
      p.blink = 1;
      p.mouth = 0.12;
      p.y = Math.sin(this.time * 1.1) * 0.008;
    } else {
      const breath = Math.sin(this.time * 1.9) * live;
      p.spX = breath * 0.02;
      p.y = breath * 0.006;
      p.aLz += breath * 0.02;
      p.aRz -= breath * 0.02;
      p.roll = Math.sin(this.time * 0.7) * 0.015 * live;
      p.hdY = s.lookX * 0.55;
      p.hdX = s.lookY * 0.28;
      p.spY = s.lookX * 0.15;
      p.lookX = s.lookX;
      p.lookY = s.lookY;
      if (s.open && !this.clip) {
        // One hand up at the menu, the other on the hip.
        p.aLz = 2.7;
        p.eLx = 0;
        p.eLz = 0.15;
        p.aRz = -0.8;
        p.eRx = 0;
        p.eRz = 1.45;
        p.hdX = -0.22;
        p.hdY = 0;
        p.mouth = 0.8;
        p.brow = 0.6;
      }
    }

    if (this.clip) {
      this.t += dt;
      CLIPS[this.clip](this.t, p);
      if (this.t >= DURATION[this.clip]) {
        const done = this.clip;
        this.clip = null;
        this.onEnd?.(done);
      }
    }

    if (live && this.time >= this.blinkAt) {
      p.blink = 1;
      if (this.time >= this.blinkAt + 0.13) this.blinkAt = this.time + 2 + Math.random() * 3.5;
    }

    const ease = this.still ? 1 : 1 - Math.exp(-dt * 13);
    const turn = this.still ? 1 : 1 - Math.exp(-dt * 9);
    for (const key of KEYS) {
      if (SNAP.has(key)) this.cur[key] = p[key];
      else this.cur[key] += (p[key] - this.cur[key]) * (key === "yaw" ? turn : ease);
    }
    this.apply();
  }

  private apply() {
    const { root, core, spine, head, arms, legs, eyes, brows, mouth, mug } = this.rig;
    const c = this.cur;
    root.rotation.y = c.yaw + c.spin;
    core.position.y = HIP * (1 - c.sq) + c.y;
    core.rotation.set(c.flip + c.pitch, 0, c.roll);
    core.scale.set(1 + c.sq * 0.5, 1 - c.sq, 1 + c.sq * 0.5);
    spine.rotation.set(c.spX, c.spY, c.spZ);
    head.rotation.set(c.hdX, c.hdY, c.hdZ);
    arms[0].shoulder.rotation.set(c.aLx, c.aLy, c.aLz);
    arms[0].elbow.rotation.set(c.eLx, 0, c.eLz);
    arms[1].shoulder.rotation.set(c.aRx, c.aRy, c.aRz);
    arms[1].elbow.rotation.set(c.eRx, 0, c.eRz);
    legs[0].hip.rotation.set(c.lLx, 0, c.lLz);
    legs[0].knee.rotation.x = c.kL;
    legs[0].foot.rotation.x = c.fL;
    legs[1].hip.rotation.set(c.lRx, 0, c.lRz);
    legs[1].knee.rotation.x = c.kR;
    legs[1].foot.rotation.x = c.fR;
    eyes.forEach((eye, i) => {
      eye.position.x = (i ? -0.1 : 0.1) + c.lookX * 0.012;
      eye.position.y = 0.285 - c.lookY * 0.01;
      eye.scale.y = 1 - 0.9 * c.blink;
    });
    for (const brow of brows) brow.position.y = 0.368 + c.brow * 0.022;
    mouth.scale.set(0.04 - 0.008 * c.mouth, 0.005 + 0.03 * c.mouth, 0.008);
    mug.visible = c.mug > 0.5;
  }
}
