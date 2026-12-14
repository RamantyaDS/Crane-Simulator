// Zoomlion cabs, shaped after the product photos instead of boxes: the carrier's full-width driver's cab with its
// chamfered front corners, a big windscreen wrapping onto the corners, the black front fascia with grille slats, the
// angular LED headlamps and the lime flash behind the door; the upper's operator cab with its raked front, floor window,
// roof window and big side window. Each body is lofted through a few outline rings (plan shapes at given heights), so
// its faces lean and taper like the real cab.
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { toCreasedNormals } from 'three-stdlib';
import { Box, Cyl, M } from './parts';
import { LAMPS } from './Zoomlion';
import { radius } from '../sim/crane';
import { cr } from '../store';

/** Cab paint: mid grey like the product photos (the carrier itself stays gunmetal), so the dark glass and fascia read. */
const CAB = new THREE.MeshStandardMaterial({ color: '#9aa1a7', metalness: 0.4, roughness: 0.35 });

type P2 = [number, number]; // x, z
interface Ring {
  y: number;
  p: P2[];
}

/** Outward horizontal normal of outline edge a→b (outline counter-clockwise seen from +y with x left, z forward). */
function edgeOut(rings: Ring[], i: number): [number, number] {
  const p = rings[0].p;
  const a = p[i];
  const b = p[(i + 1) % p.length];
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length;
  const cz = p.reduce((s, q) => s + q[1], 0) / p.length;
  let nx = b[1] - a[1];
  let nz = -(b[0] - a[0]);
  const mx = (a[0] + b[0]) / 2 - cx;
  const mz = (a[1] + b[1]) / 2 - cz;
  if (nx * mx + nz * mz < 0) (nx = -nx), (nz = -nz);
  const L = Math.hypot(nx, nz) || 1;
  return [nx / L, nz / L];
}

class Tris {
  pos: number[] = [];
  tri(a: number[], b: number[], c: number[], want: number[]) {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]));
    if (n.x * want[0] + n.y * want[1] + n.z * want[2] < 0) [b, c] = [c, b];
    this.pos.push(...a, ...b, ...c);
  }
  quad(a: number[], b: number[], c: number[], d: number[], want: number[]) {
    this.tri(a, b, c, want);
    this.tri(a, c, d, want);
  }
  geometry(crease = 0.5) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.computeVertexNormals();
    return toCreasedNormals(g, crease);
  }
}

/** Lofted body through the rings, closed with a roof. */
function loft(rings: Ring[]) {
  const t = new Tris();
  const n = rings[0].p.length;
  for (let r = 1; r < rings.length; r++) {
    const A = rings[r - 1];
    const B = rings[r];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ox, oz] = edgeOut(rings, i);
      t.quad([A.p[i][0], A.y, A.p[i][1]], [A.p[j][0], A.y, A.p[j][1]], [B.p[j][0], B.y, B.p[j][1]], [B.p[i][0], B.y, B.p[i][1]], [ox, 0.2, oz]);
    }
  }
  const top = rings[rings.length - 1];
  const tris = THREE.ShapeUtils.triangulateShape(
    top.p.map(([x, z]) => new THREE.Vector2(x, z)),
    [],
  );
  for (const [a, b, c] of tris) t.tri([top.p[a][0], top.y, top.p[a][1]], [top.p[b][0], top.y, top.p[b][1]], [top.p[c][0], top.y, top.p[c][1]], [0, 1, 0]);
  return t.geometry();
}

/** A flat panel on the face of edge i between rings ra and rb: along the edge from t0 to t1, up from fa to fb, pushed
 *  `out` metres off the face. Glass, fascia and colour flashes are drawn this way. */
function panel(t: Tris, rings: Ring[], ra: number, rb: number, i: number, t0: number, t1: number, fa: number, fb: number, out = 0.012, inward = false) {
  const n = rings[0].p.length;
  const j = (i + 1) % n;
  const [ox, oz] = edgeOut(rings, i);
  const at = (f: number, s: number) => {
    // the point s along the edge at height fraction f between the two rings
    const A = rings[ra];
    const B = rings[rb];
    const pa = [A.p[i][0] + (A.p[j][0] - A.p[i][0]) * s, A.p[i][1] + (A.p[j][1] - A.p[i][1]) * s];
    const pb = [B.p[i][0] + (B.p[j][0] - B.p[i][0]) * s, B.p[i][1] + (B.p[j][1] - B.p[i][1]) * s];
    return [pa[0] + (pb[0] - pa[0]) * f + ox * out, A.y + (B.y - A.y) * f, pa[1] + (pb[1] - pa[1]) * f + oz * out];
  };
  t.quad(at(fa, t0), at(fa, t1), at(fb, t1), at(fb, t0), inward ? [-ox, 0, -oz] : [ox, 0, oz]);
}

// ---------- carrier cab ----------
// cab frame: x left, z forward (front face at z ≈ 1.2), y up from the ground
const CAB_RINGS: Ring[] = [
  {
    y: 1.0,
    p: [
      [1.49, -1.2],
      [1.49, 0.8],
      [1.12, 1.22],
      [-1.12, 1.22],
      [-1.49, 0.8],
      [-1.49, -1.2],
    ],
  },
  {
    y: 1.95,
    p: [
      [1.49, -1.2],
      [1.49, 0.8],
      [1.12, 1.24],
      [-1.12, 1.24],
      [-1.49, 0.8],
      [-1.49, -1.2],
    ],
  },
  {
    y: 3.02,
    p: [
      [1.45, -1.2],
      [1.45, 0.52],
      [1.04, 0.94],
      [-1.04, 0.94],
      [-1.45, 0.52],
      [-1.45, -1.2],
    ],
  },
  {
    y: 3.3,
    p: [
      [1.32, -1.12],
      [1.32, 0.42],
      [0.94, 0.78],
      [-0.94, 0.78],
      [-1.32, 0.42],
      [-1.32, -1.12],
    ],
  },
];

export function CarrierCab() {
  const g = useMemo(() => {
    const body = loft(CAB_RINGS);
    const glass = new Tris();
    // windscreen wrapping onto both chamfers (edges 1, 2, 3), pillars left between the panes
    panel(glass, CAB_RINGS, 1, 2, 1, 0.12, 0.92, 0.05, 0.93);
    panel(glass, CAB_RINGS, 1, 2, 2, 0.03, 0.97, 0.05, 0.93);
    panel(glass, CAB_RINGS, 1, 2, 3, 0.08, 0.88, 0.05, 0.93);
    // door windows (left side edge 0 runs rear → front; right side edge 4 runs front → rear), the small kerb windows
    panel(glass, CAB_RINGS, 1, 2, 0, 0.5, 0.94, 0.06, 0.9);
    panel(glass, CAB_RINGS, 1, 2, 4, 0.06, 0.5, 0.06, 0.9);
    panel(glass, CAB_RINGS, 0, 1, 0, 0.8, 0.95, 0.35, 0.9);
    panel(glass, CAB_RINGS, 0, 1, 4, 0.05, 0.2, 0.35, 0.9);
    const fascia = new Tris();
    for (const e of [1, 2, 3]) panel(fascia, CAB_RINGS, 0, 1, e, 0, 1, 0, 1, 0.008);
    const lime = new Tris();
    panel(lime, CAB_RINGS, 0, 2, 0, 0.06, 0.4, 0.12, 0.8);
    panel(lime, CAB_RINGS, 0, 2, 4, 0.6, 0.94, 0.12, 0.8);
    const seams = new Tris();
    // door seams (vertical dark lines) at the front and rear of each door
    for (const [e, s] of [
      [0, 0.45],
      [0, 0.97],
      [4, 0.03],
      [4, 0.55],
    ] as const)
      panel(seams, CAB_RINGS, 0, 2, e, s - 0.006, s + 0.006, 0.02, 0.97, 0.016);
    return { body, glass: glass.geometry(0.1), fascia: fascia.geometry(), lime: lime.geometry(), seams: seams.geometry() };
  }, []);
  return (
    <group>
      <mesh geometry={g.body} material={CAB} castShadow receiveShadow />
      <mesh geometry={g.glass} material={M.glassDark} />
      <mesh geometry={g.fascia} material={M.black} />
      <mesh geometry={g.lime} material={M.zlGreen} />
      <mesh geometry={g.seams} material={M.black} />
      {/* grille: horizontal slats in the middle of the fascia, the round badge, the name above */}
      {Array.from({ length: 5 }, (_, i) => (
        <Box key={i} s={[1.3, 0.05, 0.03]} m={M.black} position={[0, 1.2 + i * 0.11, 1.245]} />
      ))}
      <Cyl r={0.11} l={0.03} axis="z" m={M.chrome} position={[0, 1.42, 1.262]} seg={20} />
      <Text position={[0, 1.83, 1.255]} fontSize={0.15} color="#e8eaec" fontWeight={700}>
        ZOOMLION
      </Text>
      {/* angular LED headlamps and day-running strips on the chamfered corners */}
      {[1, -1].map((s) => (
        <group key={s} position={[s * 1.24, 1.3, 1.11]} rotation={[0, s * -0.84, 0]}>
          <Box s={[0.5, 0.11, 0.03]} m={M.lens} rotation={[0, 0, s * 0.18]} />
          <Box s={[0.42, 0.035, 0.03]} m={M.lens} position={[0, 0.16, 0]} rotation={[0, 0, s * 0.18]} />
          <Box s={[0.22, 0.1, 0.03]} m={s > 0 ? LAMPS.indL : LAMPS.indR} position={[s * -0.18, -0.14, 0]} />
        </group>
      ))}
      {/* sun visor, roof marker lamps and the beacons */}
      <Box s={[2.0, 0.05, 0.26]} m={M.zlGunDark} position={[0, 3.05, 0.98]} rotation={[0.25, 0, 0]} />
      {[-0.6, -0.2, 0.2, 0.6].map((x) => (
        <Box key={x} s={[0.14, 0.06, 0.05]} m={M.amberLight} position={[x, 3.3, 0.78]} />
      ))}
      {[-1.15, 1.15].map((x) => (
        <Cyl key={x} r={0.08} l={0.14} m={M.amberLight} position={[x, 3.37, -0.85]} />
      ))}
      {/* wiper arms */}
      {[-0.55, 0.45].map((x) => (
        <Box key={x} s={[0.03, 0.75, 0.02]} m={M.black} position={[x, 2.3, 1.13]} rotation={[-0.42, 0, x > 0 ? 0.55 : -0.55]} />
      ))}
      {/* mirrors on long arms from the A-pillars, steps and grab handles at both doors */}
      {[1, -1].map((s) => (
        <group key={s}>
          <Cyl r={0.025} l={0.5} axis="x" m={M.black} position={[s * 1.68, 2.95, 0.62]} seg={6} />
          <Cyl r={0.025} l={0.45} m={M.black} position={[s * 1.9, 2.75, 0.62]} seg={6} />
          <Box s={[0.08, 0.55, 0.28]} m={M.black} position={[s * 1.95, 2.55, 0.62]} />
          <Box s={[0.07, 0.25, 0.22]} m={M.black} position={[s * 1.95, 2.12, 0.62]} />
          {[0.55, 0.95].map((y) => (
            <Box key={y} s={[0.42, 0.06, 0.6]} m={M.checker} position={[s * 1.55, y, 0.3]} />
          ))}
          <Cyl r={0.025} l={1.0} m={M.chrome} position={[s * 1.51, 2.3, -0.35]} seg={8} />
          <Box s={[0.03, 0.08, 0.2]} m={s > 0 ? LAMPS.indL : LAMPS.indR} position={[s * 1.5, 1.6, 0.7]} />
        </group>
      ))}
    </group>
  );
}

// ---------- operator's cab on the upper ----------
// local frame like the upper (x left = outboard, z forward), from the cab floor
const OP_RINGS: Ring[] = [
  {
    y: 0.3,
    p: [
      [0.575, -1.25],
      [0.575, 1.0],
      [0.36, 1.28],
      [-0.46, 1.28],
      [-0.575, 1.1],
      [-0.575, -1.25],
    ],
  },
  {
    y: 0.95,
    p: [
      [0.575, -1.25],
      [0.575, 1.02],
      [0.36, 1.32],
      [-0.46, 1.32],
      [-0.575, 1.12],
      [-0.575, -1.25],
    ],
  },
  {
    y: 2.08,
    p: [
      [0.56, -1.25],
      [0.56, 0.78],
      [0.35, 1.0],
      [-0.44, 1.0],
      [-0.56, 0.86],
      [-0.56, -1.25],
    ],
  },
  {
    y: 2.22,
    p: [
      [0.48, -1.18],
      [0.48, 0.7],
      [0.3, 0.88],
      [-0.38, 0.88],
      [-0.48, 0.76],
      [-0.48, -1.18],
    ],
  },
];

const TRIM = new THREE.MeshStandardMaterial({ color: '#3b3f44', roughness: 0.9, side: THREE.FrontSide });
const FRAME = new THREE.MeshStandardMaterial({ color: '#202327', metalness: 0.3, roughness: 0.6 });
const MAT = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.95 });
const SEAT = new THREE.MeshStandardMaterial({ color: '#25272a', roughness: 0.85 });

/** A bar from a to b (cab frame), square section w. */
function Strut({ a, b, w, m = FRAME }: { a: number[]; b: number[]; w: number; m?: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const d = B.clone().sub(A);
    return { pos: A.clone().add(B).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), len: d.length() };
  }, [a, b]);
  return (
    <mesh position={pos} quaternion={quat} material={m}>
      <boxGeometry args={[w, len, w]} />
    </mesh>
  );
}

/** The crane control display: load chart readout, boom diagram, bars (static picture, lit). */
function drawScreen(g: CanvasRenderingContext2D) {
  const W = 256;
  g.fillStyle = '#0b1a24';
  g.fillRect(0, 0, W, 160);
  g.fillStyle = '#9bd12a';
  g.font = 'bold 15px sans-serif';
  g.fillText('ZOOMLION  RCL', 10, 20);
  const pct = Math.min(1.25, cr.pct);
  const col = cr.pct >= 1 ? '#ff3b2f' : cr.pct > 0.9 ? '#ffc21a' : '#2fd27a';
  g.fillStyle = col;
  g.font = 'bold 30px sans-serif';
  g.fillText(`${Math.round(pct * 100)}%`, 150, 26);
  // boom sketch at its real angle
  const a = cr.angle;
  g.strokeStyle = '#4fc3f7';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(24, 132);
  g.lineTo(24 + Math.cos(a) * 100, 132 - Math.sin(a) * 100);
  g.stroke();
  g.fillStyle = '#e8eaec';
  g.font = '13px sans-serif';
  const t = (kg: number) => `${(kg / 1000).toFixed(1)} t`;
  const rows: [string, string][] = [
    ['Beban', t(cr.hookKg)],
    ['Kapasitas', cr.rating.kg > 0 ? t(cr.rating.kg) : '—'],
    ['Radius', `${radius(cr).toFixed(1)} m`],
    ['Sudut', `${((a * 180) / Math.PI).toFixed(0)}°`],
    ['Boom', `${cr.length.toFixed(1)} m`],
  ];
  rows.forEach(([k, v], i) => {
    g.fillStyle = '#9aa7b0';
    g.fillText(k, 132, 52 + i * 19);
    g.fillStyle = '#ffffff';
    g.fillText(v, 200, 52 + i * 19);
  });
  // load bar: green to 90 %, amber to 100 %, red over
  g.fillStyle = '#26323b';
  g.fillRect(10, 146, 236, 8);
  g.fillStyle = col;
  g.fillRect(10, 146, Math.min(236, 236 * (pct / 1.25)), 8);
  g.fillStyle = '#ffffff';
  g.fillRect(10 + 236 * (0.9 / 1.25), 143, 2, 14);
  g.fillRect(10 + 236 * (1 / 1.25), 143, 2, 14);
  if (cr.lockout) {
    g.fillStyle = '#ff3b2f';
    g.font = 'bold 14px sans-serif';
    g.fillText('LOCKOUT', 20, 44);
  }
}

/** The RCL display in the cab, redrawn five times a second from the crane. */
function useScreen() {
  const mat = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 160;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.userData.g = c.getContext('2d');
    drawScreen(t.userData.g);
    return new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.3 });
  }, []);
  const last = useRef(0);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < 0.2) return;
    last.current = clock.elapsedTime;
    drawScreen(mat.map!.userData.g);
    mat.map!.needsUpdate = true;
  });
  return mat;
}

/** Inside the operator's cab, as the cab camera sees it: lined walls under the windows and on the back, the window
 *  frames and pillars, roof liner round the roof window, floor mat, the seat between two consoles with joysticks, the
 *  display pod at the front right, pedals and the sun blind. */
function OperatorInterior() {
  const screen = useScreen();
  // left stick: swing (sideways) and telescope (fore-aft); right stick: hoist (sideways) and luffing (fore-aft)
  const sticks = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const [l, r] = sticks.current;
    if (l) l.rotation.set(-cr.teleLever * 0.35, 0, -cr.swingLever * 0.35);
    if (r) r.rotation.set(-cr.luffLever * 0.35, 0, -cr.hoistLever * 0.35);
  });
  const g = useMemo(() => {
    const lin = new Tris();
    const R = OP_RINGS;
    // back wall, the solid parts of the side walls, the low walls under the belt line and under the floor window
    panel(lin, R, 0, 3, 5, 0, 1, 0, 1, -0.03, true);
    panel(lin, R, 1, 2, 0, 0, 0.3, 0, 1, -0.03, true);
    panel(lin, R, 1, 2, 4, 0.45, 1, 0, 1, -0.03, true);
    for (const e of [0, 1, 3, 4]) panel(lin, R, 0, 1, e, 0, 1, 0, 1, -0.03, true);
    panel(lin, R, 0, 1, 2, 0, 1, 0, 0.2, -0.03, true);
    // floor
    const floor = new Tris();
    const p0 = R[0].p;
    const tris = THREE.ShapeUtils.triangulateShape(
      p0.map(([x, z]) => new THREE.Vector2(x, z)),
      [],
    );
    for (const [a, b, c] of tris) floor.tri([p0[a][0] * 0.96, 0.32, p0[a][1] * 0.97], [p0[b][0] * 0.96, 0.32, p0[b][1] * 0.97], [p0[c][0] * 0.96, 0.32, p0[c][1] * 0.97], [0, 1, 0]);
    return { lin: lin.geometry(), floor: floor.geometry() };
  }, []);
  // frame bars: pillars at the corners, belt line, roof rail, floor window sill (just inside the shell)
  const R = OP_RINGS;
  const P = (r: number, i: number) => {
    const [x, z] = R[r].p[i];
    return [x * 0.95, R[r].y, z * 0.96 - 0.01];
  };
  const bars: [number[], number[], number][] = [];
  for (const i of [1, 2, 3, 4]) bars.push([P(1, i), P(2, i), 0.045]);
  for (const i of [0, 5]) bars.push([P(0, i), P(2, i), 0.08]);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    bars.push([P(1, i), P(1, j), 0.035]);
    bars.push([P(2, i), P(2, j), 0.045]);
  }
  bars.push([P(0, 2), P(0, 3), 0.035]);
  // the door's rear post on the inboard side, the big window's rear post on the outboard side
  const at = (i: number, t: number, r: number) => {
    const a = R[r].p[i];
    const b = R[r].p[(i + 1) % 6];
    return [(a[0] + (b[0] - a[0]) * t) * 0.95, R[r].y, (a[1] + (b[1] - a[1]) * t) * 0.96];
  };
  bars.push([at(4, 0.46, 1), at(4, 0.46, 2), 0.045]);
  bars.push([at(0, 0.29, 1), at(0, 0.29, 2), 0.045]);
  return (
    <group>
      <mesh geometry={g.lin} material={TRIM} />
      <mesh geometry={g.floor} material={MAT} />
      {bars.map(([a, b, w], i) => (
        <Strut key={i} a={a} b={b} w={w} />
      ))}
      {/* roof liner round the roof window */}
      <Box s={[1.04, 0.03, 0.42]} m={TRIM} position={[0, 2.05, -1.0]} />
      <Box s={[1.04, 0.03, 0.2]} m={TRIM} position={[0, 2.05, 0.82]} />
      {[-1, 1].map((k) => (
        <Box key={k} s={[0.17, 0.03, 1.28]} m={TRIM} position={[k * 0.44 + 0.04, 2.05, 0.08]} />
      ))}
      {/* seat on its pedestal, headrest */}
      <Box s={[0.3, 0.38, 0.3]} m={FRAME} position={[0, 0.52, -0.2]} />
      <Box s={[0.54, 0.14, 0.52]} r={0.05} m={SEAT} position={[0, 0.78, -0.15]} />
      <Box s={[0.52, 0.74, 0.13]} r={0.05} m={SEAT} position={[0, 1.2, -0.45]} rotation={[-0.15, 0, 0]} />
      <Box s={[0.3, 0.2, 0.1]} r={0.04} m={SEAT} position={[0, 1.66, -0.53]} rotation={[-0.15, 0, 0]} />
      {/* consoles with the joysticks (left: swing / telescope, right: luffing / hoist) and switch panels */}
      {[1, -1].map((k) => (
        <group key={k} position={[k * 0.38, 0, 0]}>
          <Box s={[0.2, 0.42, 0.7]} r={0.03} m={FRAME} position={[0, 0.6, 0.0]} />
          <Box s={[0.2, 0.06, 0.32]} r={0.02} m={SEAT} position={[0, 0.84, -0.2]} />
          <Box s={[0.16, 0.02, 0.26]} m={M.dash} position={[0, 0.82, 0.18]} />
          <group ref={(o) => (sticks.current[k > 0 ? 0 : 1] = o)} position={[0, 0.84, 0.12]}>
            <Cyl r={0.018} l={0.16} m={M.black} position={[0, 0.08, 0]} seg={8} />
            <Box s={[0.06, 0.1, 0.06]} r={0.02} m={M.black} position={[0, 0.18, 0]} />
          </group>
          {[-0.05, 0, 0.05].map((z) => (
            <Box key={z} s={[0.03, 0.015, 0.025]} m={M.amberLight} position={[k * -0.04, 0.835, 0.25 + z]} />
          ))}
        </group>
      ))}
      {/* display pod at the front right, the camera monitor on the pillar above it */}
      <group position={[-0.32, 1.05, 0.78]} rotation={[-0.45, 0.35, 0]}>
        <Box s={[0.36, 0.25, 0.08]} r={0.02} m={FRAME} />
        <mesh position={[0, 0, -0.045]} rotation={[0, Math.PI, 0]} material={screen}>
          <planeGeometry args={[0.32, 0.2]} />
        </mesh>
      </group>
      <Box s={[0.3, 0.3, 0.4]} m={FRAME} position={[-0.38, 0.75, 0.75]} />
      <group position={[-0.44, 1.98, 0.62]} rotation={[0.45, 0.6, 0]}>
        <Box s={[0.2, 0.14, 0.05]} m={FRAME} />
        <mesh position={[0, 0, -0.03]} rotation={[0, Math.PI, 0]} material={M.dash}>
          <planeGeometry args={[0.17, 0.11]} />
        </mesh>
      </group>
      {/* pedals, sun blind roll, interior lamp */}
      {[-0.12, 0.12].map((x) => (
        <Box key={x} s={[0.1, 0.03, 0.2]} m={M.black} position={[x, 0.42, 0.85]} rotation={[0.5, 0, 0]} />
      ))}
      <Cyl r={0.035} l={0.85} axis="x" m={FRAME} position={[0, 2.0, 0.9]} seg={10} />
      <Box s={[0.18, 0.02, 0.1]} m={M.lens} position={[0, 2.035, -0.3]} />
    </group>
  );
}

export function OperatorCab() {
  const g = useMemo(() => {
    const body = loft(OP_RINGS);
    const glass = new Tris();
    // floor window and windscreen on the front, both front corners, the big outboard window and the door
    panel(glass, OP_RINGS, 0, 1, 2, 0.06, 0.94, 0.2, 0.95);
    panel(glass, OP_RINGS, 1, 2, 2, 0.04, 0.96, 0.04, 0.95);
    panel(glass, OP_RINGS, 1, 2, 1, 0.1, 0.9, 0.04, 0.92);
    panel(glass, OP_RINGS, 1, 2, 3, 0.1, 0.9, 0.04, 0.92);
    panel(glass, OP_RINGS, 1, 2, 0, 0.3, 0.96, 0.04, 0.92);
    panel(glass, OP_RINGS, 1, 2, 4, 0.05, 0.45, 0.04, 0.92);
    const lime = new Tris();
    for (const e of [0, 4, 5]) panel(lime, OP_RINGS, 0, 1, e, 0, 1, 0, 0.42);
    return { body, glass: glass.geometry(0.1), lime: lime.geometry() };
  }, []);
  // roof window (operators look up at the boom)
  return (
    <group>
      <mesh geometry={g.body} material={M.lbWhite} castShadow receiveShadow />
      <mesh geometry={g.glass} material={M.glassDark} />
      <mesh geometry={g.lime} material={M.zlGreen} />
      <OperatorInterior />
      <mesh position={[0.04, 2.225, 0.2]} rotation={[-Math.PI / 2, 0, 0]} material={M.glassDark}>
        <planeGeometry args={[0.7, 1.1]} />
      </mesh>
      {/* sun blind rail, wiper, roof guard and work lights, door handle */}
      <Box s={[0.03, 0.8, 0.02]} m={M.black} position={[0.0, 1.4, 1.23]} rotation={[-0.24, 0, 0.45]} />
      {[-0.4, 0.4].map((x) => (
        <group key={x}>
          <Box s={[0.04, 0.04, 2.1]} m={M.hookYellow} position={[x, 2.42, -0.1]} />
          {[-1.0, 0.8].map((z) => (
            <Box key={z} s={[0.04, 0.2, 0.04]} m={M.hookYellow} position={[x, 2.32, z]} />
          ))}
        </group>
      ))}
      {[-0.25, 0.25].map((x) => (
        <Box key={x} s={[0.2, 0.12, 0.1]} m={M.lens} position={[x, 2.3, 0.9]} />
      ))}
      <Cyl r={0.08} l={0.14} m={M.amberLight} position={[0, 2.3, -0.95]} />
      <Box s={[0.03, 0.04, 0.22]} m={M.chrome} position={[-0.585, 1.1, -0.6]} />
    </group>
  );
}
