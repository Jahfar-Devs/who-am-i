import {
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CylinderGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  PlaneGeometry,
  RedFormat,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";

type V3 = [number, number, number];
type Side = 1 | -1;

/** Height of the hip joint above the ground, and the length of a straight leg. */
export const HIP = 0.78;
export const LEG = 0.61;

/** The joints the animator turns. +X is the character's left, +Z is the way it faces. */
export type Rig = {
  root: Group;
  core: Group;
  spine: Group;
  head: Group;
  arms: { shoulder: Group; elbow: Group }[];
  legs: { hip: Group; knee: Group; foot: Group }[];
  eyes: Group[];
  brows: Mesh[];
  mouth: Mesh;
  mug: Group;
  dispose: () => void;
};

/**
 * The character from the sheet as a small low-poly figure: black hoodie with an
 * accent hood lining, sleeve stripes and chest logo, black cargo trousers,
 * black/white trainers, wavy black hair, beard and a watch on the left wrist.
 * Index 0 of `arms`, `legs`, `eyes` and `brows` is the character's left.
 */
export function buildCharacter(accent: string): Rig {
  // Four flat light bands, for the drawn look of the sheet.
  const ramp = new DataTexture(new Uint8Array([90, 155, 215, 255]), 4, 1, RedFormat);
  ramp.minFilter = ramp.magFilter = NearestFilter;
  ramp.needsUpdate = true;

  const toon = (color: string) => new MeshToonMaterial({ color, gradientMap: ramp });
  const flat = (color: string) => new MeshBasicMaterial({ color });
  const m = {
    hoodie: toon("#26272e"),
    pocket: toon("#2c2d34"),
    pants: toon("#18191e"),
    skin: toon("#c98f66"),
    nose: toon("#b67f59"),
    hair: toon("#17171c"),
    shoe: toon("#101013"),
    white: toon("#f1f1ec"),
    metal: toon("#4b505a"),
    accent: flat(accent),
    eye: flat("#120d0b"),
    glint: flat("#ffffff"),
    mouth: flat("#4a1e18"),
  };

  const ball = new SphereGeometry(1, 24, 16);
  const cube = new BoxGeometry(1, 1, 1);

  const group = (parent: Object3D, pos: V3) => {
    const g = new Group();
    g.position.set(...pos);
    parent.add(g);
    return g;
  };
  const add = (parent: Object3D, geo: BufferGeometry, mat: Material, pos: V3, scale: V3 | number = 1, rot: V3 = [0, 0, 0]) => {
    const mesh = new Mesh(geo, mat);
    mesh.position.set(...pos);
    if (typeof scale === "number") mesh.scale.setScalar(scale);
    else mesh.scale.set(...scale);
    mesh.rotation.set(...rot);
    parent.add(mesh);
    return mesh;
  };

  const root = new Group();
  const core = group(root, [0, HIP, 0]);
  add(core, ball, m.pants, [0, 0, 0], [0.225, 0.13, 0.17]);

  // Legs: hip -> knee -> ankle, with a cargo pocket and a trainer.
  const leg = (side: Side) => {
    const hip = group(core, [side * 0.105, -0.03, 0]);
    add(hip, new CapsuleGeometry(0.1, 0.2, 4, 12), m.pants, [0, -0.15, 0]);
    add(hip, cube, m.pocket, [side * 0.095, -0.17, 0], [0.035, 0.13, 0.12]);
    const knee = group(hip, [0, -0.31, 0]);
    add(knee, new CapsuleGeometry(0.085, 0.17, 4, 12), m.pants, [0, -0.14, 0]);
    const foot = group(knee, [0, -0.3, 0]);
    add(foot, new CylinderGeometry(0.078, 0.078, 0.06, 14), m.shoe, [0, -0.02, -0.005]);
    add(foot, cube, m.white, [0, -0.117, 0.045], [0.135, 0.046, 0.275]);
    add(foot, ball, m.shoe, [0, -0.07, 0.035], [0.068, 0.07, 0.13]);
    add(foot, ball, m.white, [0, -0.085, 0.125], [0.064, 0.045, 0.07]);
    add(foot, cube, m.accent, [0, -0.06, -0.097], [0.05, 0.04, 0.012]);
    for (const s of [1, -1]) add(foot, cube, m.accent, [s * 0.068, -0.075, 0.03], [0.006, 0.02, 0.09]);
    return { hip, knee, foot };
  };

  // Hoodie: body, hem, pouch pocket, chest logo, drawstrings and the lined hood.
  const spine = group(core, [0, 0.02, 0]);
  add(spine, new CapsuleGeometry(0.2, 0.2, 6, 18), m.hoodie, [0, 0.27, 0], [1.2, 1, 0.88]);
  add(spine, new CylinderGeometry(0.235, 0.228, 0.08, 22), m.hoodie, [0, 0.02, 0], [1.04, 1, 0.8]);
  add(spine, cube, m.pocket, [0, 0.12, 0.166], [0.24, 0.11, 0.02]);

  const art = document.createElement("canvas");
  art.width = 128;
  art.height = 64;
  const ink = art.getContext("2d")!;
  ink.fillStyle = accent;
  ink.font = "bold 58px ui-monospace, Menlo, Consolas, monospace";
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.fillText("</>", 64, 34);
  const logo = new CanvasTexture(art);
  logo.colorSpace = SRGBColorSpace;
  add(spine, new PlaneGeometry(0.2, 0.1), new MeshBasicMaterial({ map: logo, transparent: true }), [0.095, 0.39, 0.174], 1, [0, 0.45, 0]);

  for (const s of [1, -1]) {
    add(spine, new CylinderGeometry(0.008, 0.008, 0.13, 6), m.metal, [s * 0.045, 0.43, 0.18]);
    add(spine, ball, m.white, [s * 0.045, 0.36, 0.18], 0.012);
  }
  add(spine, new TorusGeometry(0.14, 0.055, 10, 22), m.hoodie, [0, 0.545, -0.01], [1.15, 1, 1], [Math.PI / 2 + 0.25, 0, 0]);
  add(spine, new TorusGeometry(0.118, 0.042, 8, 22), m.accent, [0, 0.578, 0], [1.1, 1, 1], [Math.PI / 2 + 0.25, 0, 0]);
  add(spine, ball, m.hoodie, [0, 0.52, -0.17], [0.2, 0.15, 0.12]);
  add(spine, new CylinderGeometry(0.07, 0.07, 0.14, 12), m.skin, [0, 0.61, 0]);

  // Arms: shoulder -> elbow -> hand, with the double sleeve stripe.
  const arm = (side: Side) => {
    const shoulder = group(spine, [side * 0.235, 0.45, 0]);
    add(shoulder, ball, m.hoodie, [0, 0, 0], 0.082);
    add(shoulder, new CapsuleGeometry(0.075, 0.14, 4, 12), m.hoodie, [0, -0.12, 0]);
    const elbow = group(shoulder, [0, -0.24, 0]);
    add(elbow, new CapsuleGeometry(0.068, 0.12, 4, 12), m.hoodie, [0, -0.1, 0]);
    add(elbow, new CylinderGeometry(0.073, 0.073, 0.045, 12), m.hoodie, [0, -0.2, 0]);
    add(elbow, ball, m.skin, [0, -0.265, 0], [0.062, 0.07, 0.062]);
    for (const z of [0.022, -0.022]) {
      add(shoulder, cube, m.accent, [side * 0.076, -0.12, z], [0.006, 0.2, 0.014]);
      add(elbow, cube, m.accent, [side * 0.069, -0.09, z], [0.006, 0.15, 0.014]);
    }
    return { shoulder, elbow };
  };

  const arms = [arm(1), arm(-1)];
  const legs = [leg(1), leg(-1)];

  // Watch on the left wrist.
  add(arms[0].elbow, new CylinderGeometry(0.076, 0.076, 0.03, 12), m.shoe, [0, -0.2, 0]);
  add(arms[0].elbow, cube, m.metal, [0.076, -0.2, 0], [0.014, 0.05, 0.046]);

  // Coffee mug, held in the right hand while sipping.
  const mug = group(arms[1].elbow, [0, -0.3, 0.075]);
  mug.rotation.x = Math.PI / 2;
  add(mug, new CylinderGeometry(0.065, 0.058, 0.12, 16), m.metal, [0, 0, 0]);
  add(mug, new CylinderGeometry(0.056, 0.056, 0.004, 16), m.mouth, [0, 0.06, 0]);
  add(mug, new TorusGeometry(0.035, 0.012, 6, 12), m.metal, [-0.07, 0, 0]);
  add(mug, new CylinderGeometry(0.066, 0.062, 0.035, 16), m.accent, [0, 0.01, 0]);
  mug.visible = false;

  // Head. The skull sits low on the hood so the figure reads as a mini.
  const head = group(spine, [0, 0.66, 0]);
  const skull: V3 = [0, 0.275, 0.01];
  add(head, ball, m.skin, skull, [0.29, 0.3, 0.282]);
  for (const s of [1, -1]) add(head, ball, m.skin, [s * 0.285, 0.26, 0], [0.04, 0.055, 0.03]);
  add(head, ball, m.nose, [0, 0.215, 0.292], [0.03, 0.035, 0.03]);

  const eyes: Group[] = [];
  const brows: Mesh[] = [];
  for (const s of [1, -1]) {
    const eye = group(head, [s * 0.1, 0.285, 0.272]);
    add(eye, ball, m.eye, [0, 0, 0], [0.036, 0.05, 0.02]);
    add(eye, ball, m.glint, [0.012, 0.018, 0.016], 0.011);
    eyes.push(eye);
    brows.push(add(head, cube, m.hair, [s * 0.1, 0.368, 0.264], [0.095, 0.024, 0.02], [0, 0, s * -0.05]));
    // Moustache, one half per side.
    add(head, ball, m.hair, [s * 0.036, 0.166, 0.283], [0.045, 0.015, 0.012], [0, 0, s * -0.2]);
  }
  const mouth = add(head, ball, m.mouth, [0, 0.133, 0.279], [0.034, 0.012, 0.008]);

  // Beard: the lower shell of the skull, plus the jaw line up to the ears.
  add(head, new SphereGeometry(1, 24, 10, 0, Math.PI * 2, 2.2, Math.PI - 2.2), m.hair, skull, [0.296, 0.306, 0.288]);
  for (const s of [1, -1]) add(head, ball, m.hair, [s * 0.262, 0.175, 0.06], [0.022, 0.085, 0.06]);

  // Hair: one mass set up and back from the skull, so the face shows through the
  // front and the sides fall past the ears, then a centre-parted fringe.
  add(head, ball, m.hair, [0, 0.33, -0.05], [0.335, 0.315, 0.31]);
  for (const s of [1, -1]) {
    add(head, ball, m.hair, [s * 0.15, 0.47, 0.17], [0.16, 0.065, 0.1], [0, s * 0.35, s * -0.75]);
    add(head, ball, m.hair, [s * 0.1, 0.585, -0.02], [0.18, 0.07, 0.21], [0, 0, s * -0.2]);
  }

  const dispose = () => {
    ramp.dispose();
    logo.dispose();
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      (o.material as Material).dispose();
    });
  };

  return { root, core, spine, head, arms, legs, eyes, brows, mouth, mug, dispose };
}
