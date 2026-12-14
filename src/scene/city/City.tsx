// West Jakarta around the Latumenten flyover, from OpenStreetMap: roads with markings, kerbs and the TransJakarta
// busway, the elevated toll road and flyovers on their piers, kampung houses and ruko extruded from their footprints
// (heights from the levels, else estimated), roof water tanks, the KRL tracks with catenary and Grogol station, the
// flyover under construction with its piers, the work zone, and the trees and lamps along the route.
import { Billboard, Text } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CITY_BIN, CAP_HALF, TRAILER_LEN, CATENARY_Y, CITY_DATA, DECK, DECK_S0, DECK_S1, DECK_W, DECK_YAW, GIRDER, JPO_Y, PIERS, SPAN, STREET, TRACKS, TRAILERS, WORK_SPOT, deckAt, deckTop, pierCap } from '../../sim/city';
import { LeafTrees, type TreeAt } from '../treeKit';
import { routeAt, routeLength } from '../../sim/convoy';
import { useCanvasTexture } from '../parts';
import { GeoBuf, dashes, polygon, ribbon, wall } from './cityGeo';
import { CityVehicles } from './CityVehicles';
import { PUSAT } from '../../sim/map';
import { PusatExtras } from './PusatExtras';

const tex = (draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 256, h = 256) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const noise = (g: CanvasRenderingContext2D, w: number, h: number, n: number, rgb: (v: number) => string) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rgb(Math.random());
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
};

function materials() {
  const asphalt = tex((g, w, h) => {
    g.fillStyle = '#4a4b4d';
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 9000, (v) => `rgba(${60 + v * 60},${60 + v * 60},${62 + v * 60},0.5)`);
    // patches and tyre-polished lanes
    g.fillStyle = 'rgba(30,30,32,0.18)';
    for (let i = 0; i < 6; i++) g.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 10 + Math.random() * 40);
  });
  const ballast = tex((g, w, h) => {
    g.fillStyle = '#6f675c';
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 12000, (v) => `rgba(${90 + v * 80},${84 + v * 70},${74 + v * 60},0.6)`);
    // concrete sleepers across (v along the track: 0.6 m pitch over 256 px = 4 sleepers per tile of 2.4 m)
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#9d9a92';
      g.fillRect(18, i * 64 + 22, w - 36, 20);
    }
  });
  const facade = tex((g, w, h) => {
    // one bay (3 m) of one floor (3.3 m): plaster, a window with frame and sill, a vent block
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 3000, (v) => `rgba(${200 + v * 50},${200 + v * 50},${200 + v * 50},0.35)`);
    g.fillStyle = '#3b4650';
    g.fillRect(56, 70, 144, 112);
    g.fillStyle = '#7d8b96';
    g.fillRect(60, 74, 66, 104);
    g.fillRect(130, 74, 66, 104);
    g.fillStyle = '#d9d4ca';
    g.fillRect(48, 182, 160, 10);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, h - 14, w, 14); // floor line
    g.fillStyle = 'rgba(60,40,20,0.12)';
    g.fillRect(0, 186, w, 70); // rain streaks
  });
  const curtain = tex((g, w, h) => {
    // one 3 m × 3.6 m module of a curtain wall: tinted glass with a mullion grid and a spandrel band
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#5f86a6');
    grd.addColorStop(1, '#3f6584');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b3d4b';
    g.fillRect(0, h - 40, w, 40);
    g.fillStyle = '#c9d3da';
    g.fillRect(0, 0, 6, h);
    g.fillRect(w / 2 - 3, 0, 6, h - 40);
    g.fillRect(0, h - 44, w, 5);
    noise(g, w, h, 400, (v) => `rgba(255,255,255,${0.04 + v * 0.06})`);
  });
  return {
    glass: new THREE.MeshStandardMaterial({ map: curtain, roughness: 0.18, metalness: 0.55, vertexColors: true }),
    ground: new THREE.MeshStandardMaterial({ color: '#8a8676', roughness: 1 }),
    asphalt: new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.92 }),
    busway: new THREE.MeshStandardMaterial({ map: asphalt, color: '#c88a7c', roughness: 0.9 }),
    mark: new THREE.MeshStandardMaterial({ color: '#f1f1ea', roughness: 0.7 }),
    markY: new THREE.MeshStandardMaterial({ color: '#f2c12e', roughness: 0.7 }),
    kerb: new THREE.MeshStandardMaterial({ color: '#b9b6ad', roughness: 0.9 }),
    concrete: new THREE.MeshStandardMaterial({ color: '#a9a69e', roughness: 0.9 }),
    concreteNew: new THREE.MeshStandardMaterial({ color: '#c3c0b7', roughness: 0.85 }),
    walls: new THREE.MeshStandardMaterial({ map: facade, vertexColors: true, roughness: 0.85 }),
    roofs: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    green: new THREE.MeshStandardMaterial({ color: '#5f7a43', roughness: 1 }),
    water: new THREE.MeshStandardMaterial({ color: '#4c5a4e', roughness: 0.2, metalness: 0.2 }),
    ballast: new THREE.MeshStandardMaterial({ map: ballast, roughness: 1 }),
    rail: new THREE.MeshStandardMaterial({ color: '#8a8b8e', metalness: 0.8, roughness: 0.35 }),
    steel: new THREE.MeshStandardMaterial({ color: '#7d858c', metalness: 0.6, roughness: 0.45 }),
    wire: new THREE.MeshStandardMaterial({ color: '#2b2b2b', metalness: 0.6, roughness: 0.5 }),
    tank: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
    barrier: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    yellow: new THREE.MeshBasicMaterial({ color: '#ffd21a', transparent: true, opacity: 0.85, depthWrite: false }),
  };
}
export type Mats = ReturnType<typeof materials>;

const MAIN = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);

function Roads({ m }: { m: Mats }) {
  const geo = useMemo(() => {
    const asphalt = new GeoBuf();
    const bus = new GeoBuf();
    const mark = new GeoBuf();
    const markY = new GeoBuf();
    const kerb = new GeoBuf();
    const deck = new GeoBuf();
    const piers = new GeoBuf();
    for (const r of CITY_DATA.roads) {
      if (r.k === 'construction') continue; // drawn from DECK
      const pts = r.p.map(([x, z, h]) => [x, z, h]);
      const high = r.p.some((q) => q[2] > 0.5);
      const y = high ? 0.05 : r.k === 'busway' ? 0.045 : MAIN.has(r.k) ? 0.04 : 0.03;
      const half = r.w / 2;
      ribbon(r.k === 'busway' ? bus : asphalt, pts, -half, half, y, 8);
      if (MAIN.has(r.k) && !high) {
        // kerbs and edge lines
        for (const s of [-1, 1]) {
          ribbon(kerb, pts, s * half, s * (half + 0.35), 0.15, 4);
          wall(kerb, pts, s * half, 0.04, 0.15);
        }
      }
      if (MAIN.has(r.k) || r.k === 'busway') {
        const lanes = Math.max(1, Math.round((r.w - 1) / 3.3));
        for (const s of [-1, 1]) ribbon(r.k === 'busway' ? markY : mark, pts, s * (half - 0.45), s * (half - 0.3), y + 0.01, 4);
        if (r.o) for (let i = 1; i < lanes; i++) dashes(mark, pts, -half + 0.5 + i * ((r.w - 1) / lanes), 3, 5, 0.15, y + 0.01);
        else if (lanes > 1) dashes(markY, pts, 0, 4, 4, 0.15, y + 0.01);
      }
      if (r.k === 'busway' && !high) for (const s of [-1, 1]) ribbon(kerb, pts, s * half, s * (half + 0.3), 0.25, 4);
      if (high) {
        // elevated deck: slab under the road, parapets, and piers where it stands high
        const hi = pts.filter((p) => p[2] > 0.5);
        if (hi.length < 2) continue;
        for (const s of [-1, 1]) {
          wall(deck, pts, s * (half + 0.3), -1.7, 1.0);
          wall(deck, pts, s * half, 0.05, 1.0);
          ribbon(deck, pts, s * half, s * (half + 0.3), 1.0, 4);
        }
        // soffit
        const e = pts.map((p) => [p[0], p[1], p[2] - 1.7]);
        ribbon(deck, e, -half - 0.3, half + 0.3, 0, 8);
        let acc = 0;
        for (let i = 1; i < pts.length; i++) {
          const [ax, az, ah] = pts[i - 1];
          const [bx, bz, bh] = pts[i];
          const L = Math.hypot(bx - ax, bz - az);
          const yaw = Math.atan2(-(bz - az), bx - ax);
          for (let t = (30 - acc) % 30; t < L; t += 30) {
            const f = t / L;
            const h = ah + (bh - ah) * f;
            if (h < 3.5) continue;
            const x = ax + (bx - ax) * f;
            const z = az + (bz - az) * f;
            const top = h - 1.7;
            piers.box(x, (top - 1.4) / 2, z, 0.9, (top - 1.4) / 2, Math.min(half * 0.55, 2.4), yaw);
            piers.box(x, top - 0.7, z, 1.0, 0.7, half + 0.2, yaw);
          }
          acc = (acc + L) % 30;
        }
      }
    }
    return { asphalt: asphalt.geometry(), bus: bus.geometry(), mark: mark.geometry(), markY: markY.geometry(), kerb: kerb.geometry(), deck: deck.geometry(), piers: piers.geometry() };
  }, []);
  return (
    <group>
      <mesh geometry={geo.asphalt} material={m.asphalt} receiveShadow />
      <mesh geometry={geo.bus} material={m.busway} receiveShadow />
      <mesh geometry={geo.mark} material={m.mark} receiveShadow />
      <mesh geometry={geo.markY} material={m.markY} receiveShadow />
      <mesh geometry={geo.kerb} material={m.kerb} receiveShadow />
      <mesh geometry={geo.deck} material={m.concrete} castShadow receiveShadow />
      <mesh geometry={geo.piers} material={m.concrete} castShadow receiveShadow />
    </group>
  );
}

function hash(x: number, z: number) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
const WALL_COLS = ['#efe9dc', '#e8dcc4', '#d9d4c8', '#f3efe6', '#d8c9a8', '#c9d3cf', '#e6d2c2', '#bfc6cc', '#f0e2b6', '#d5e0c8', '#e7c9b0', '#c4b8a4'].map((c) => new THREE.Color(c));
const ROOF_COLS = { tile: new THREE.Color('#9c4f37'), tile2: new THREE.Color('#7e4434'), flat: new THREE.Color('#9e9c96'), flat2: new THREE.Color('#85837e'), metal: new THREE.Color('#5c7f96'), metal2: new THREE.Color('#7c8a5c') };

/** Buildings in 300 m chunks (culled by the camera): walls with a facade texture, roofs, water tanks. */
function Buildings({ m }: { m: Mats }) {
  const [chunks, setChunks] = useState<{ walls: THREE.BufferGeometry; roofs: THREE.BufferGeometry; tanks: THREE.BufferGeometry; glass: THREE.BufferGeometry; cx: number; cz: number }[]>([]);
  // chunks beyond the fog are not drawn at all (the Central Jakarta map is 3 × 6 km)
  const groups = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ camera }) => {
    chunks.forEach((c, i) => {
      const g = groups.current[i];
      if (g) g.visible = Math.hypot(c.cx - camera.position.x, c.cz - camera.position.z) < 950;
    });
  });
  useEffect(() => {
    let alive = true;
    void (async () => {
      const buf = await (await fetch((import.meta.env.BASE_URL ?? '/') + 'city/' + CITY_BIN)).arrayBuffer();
      const v = new DataView(buf);
      const n = v.getUint32(0, true);
      let o = 4;
      const map = new Map<string, { w: GeoBuf; r: GeoBuf; t: GeoBuf; g: GeoBuf }>();
      for (let b = 0; b < n; b++) {
        const k = v.getUint8(o);
        const kind = v.getUint8(o + 1);
        const h = v.getUint16(o + 2, true) / 10;
        o += 4;
        const pts: number[][] = [];
        for (let i = 0; i < k; i++) pts.push([v.getInt16(o + i * 4, true) / 10, v.getInt16(o + i * 4 + 2, true) / 10]);
        o += k * 4;
        const cx = pts.reduce((a, p) => a + p[0], 0) / k;
        const cz = pts.reduce((a, p) => a + p[1], 0) / k;
        const key = `${Math.floor(cx / 300)},${Math.floor(cz / 300)}`;
        let c = map.get(key);
        if (!c) map.set(key, (c = { w: new GeoBuf(), r: new GeoBuf(), t: new GeoBuf(), g: new GeoBuf() }));
        const r = hash(cx, cz);
        const wc = WALL_COLS[Math.floor(r * WALL_COLS.length)];
        c.w.colour = [wc.r, wc.g, wc.b];
        // glass towers: curtain wall in 3 m × 3.6 m modules, a little tint per tower
        const tower = kind === 4;
        const wb = tower ? c.g : c.w;
        if (tower) c.g.colour = [0.8 + r * 0.25, 0.85 + r * 0.15, 0.9 + (1 - r) * 0.1];
        // walls: u in 3 m bays, v in 3.3 m floors
        let u = 0;
        for (let i = 0; i < k; i++) {
          const a = pts[i];
          const bb = pts[(i + 1) % k];
          const L = Math.hypot(bb[0] - a[0], bb[1] - a[1]);
          // outward normal of a counter-clockwise ring (in x, z): (dz, −dx)
          const want = [(bb[1] - a[1]) / (L || 1), 0, -(bb[0] - a[0]) / (L || 1)];
          wb.quad([a[0], 0, a[1]], [bb[0], 0, bb[1]], [bb[0], h, bb[1]], [a[0], h, a[1]], want, [u / 3, 0], [(u + L) / 3, 0], [(u + L) / 3, h / (tower ? 3.6 : 3.3)], [u / 3, h / (tower ? 3.6 : 3.3)]);
          u += L;
        }
        const area = Math.abs(pts.reduce((a, p, i) => a + p[0] * pts[(i + 1) % k][1] - pts[(i + 1) % k][0] * p[1], 0) / 2);
        const rc = kind === 2 ? (r > 0.5 ? ROOF_COLS.metal : ROOF_COLS.metal2) : kind === 0 && area < 160 && r < 0.62 ? (r < 0.3 ? ROOF_COLS.tile : ROOF_COLS.tile2) : r < 0.5 ? ROOF_COLS.flat : ROOF_COLS.flat2;
        c.r.colour = [rc.r, rc.g, rc.b];
        polygon(c.r, pts, h);
        // flat-roofed houses and ruko often carry a water tank (toren)
        if (rc === ROOF_COLS.flat || rc === ROOF_COLS.flat2) {
          if (hash(cz, cx) < 0.35 && area > 35) {
            c.t.colour = hash(cx + 1, cz) < 0.5 ? [0.2, 0.42, 0.75] : hash(cx, cz + 1) < 0.6 ? [0.85, 0.5, 0.15] : [0.85, 0.85, 0.82];
            c.t.box(cx, h + 0.75, cz, 0.55, 0.75, 0.55, r * 3);
            c.t.colour = [0.45, 0.45, 0.45];
            c.t.box(cx, h + 0.1, cz, 0.7, 0.1, 0.7, r * 3);
          }
        }
      }
      if (!alive) return;
      setChunks(
        [...map.entries()].map(([key, c]) => {
          const [kx, kz] = key.split(',').map(Number);
          return { walls: c.w.geometry(), roofs: c.r.geometry(), tanks: c.t.geometry(), glass: c.g.geometry(), cx: (kx + 0.5) * 300, cz: (kz + 0.5) * 300 };
        }),
      );
    })();
    return () => {
      alive = false;
    };
  }, []);
  return (
    <group>
      {chunks.map((c, i) => (
        <group key={i} ref={(o) => (groups.current[i] = o)}>
          <mesh geometry={c.walls} material={m.walls} castShadow receiveShadow />
          <mesh geometry={c.roofs} material={m.roofs} receiveShadow />
          <mesh geometry={c.tanks} material={m.tank} castShadow />
          <mesh geometry={c.glass} material={m.glass} castShadow receiveShadow />
        </group>
      ))}
    </group>
  );
}

function GroundAndAreas({ m }: { m: Mats }) {
  const geo = useMemo(() => {
    const green = new GeoBuf();
    const water = new GeoBuf();
    for (const a of CITY_DATA.areas) {
      if (a.k === 'rail') continue;
      try {
        polygon(a.k === 'water' ? water : green, a.p, a.k === 'water' ? 0.01 : 0.02);
      } catch {
        /* a self-touching outline: skip */
      }
    }
    return { green: green.geometry(), water: water.geometry() };
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -800]} material={m.ground} receiveShadow>
        <planeGeometry args={[5000, 5000]} />
      </mesh>
      <mesh geometry={geo.green} material={m.green} receiveShadow />
      <mesh geometry={geo.water} material={m.water} />
    </group>
  );
}

/** KRL tracks: ballast with sleepers, rails, catenary masts and wires; Grogol station platforms. */
function Railway({ m }: { m: Mats }) {
  const geo = useMemo(() => {
    const ballast = new GeoBuf();
    const rails = new GeoBuf();
    const steel = new GeoBuf();
    const wire = new GeoBuf();
    const plat = new GeoBuf();
    for (const t of TRACKS) {
      const pts = t.map(([x, z]) => [x, z, 0]);
      ribbon(ballast, pts, -1.7, 1.7, 0.06, 2.4);
      for (const s of [-0.75, 0.75]) {
        ribbon(rails, pts, s - 0.04, s + 0.04, 0.22, 4);
        wall(rails, pts, s - 0.04, 0.08, 0.22);
        wall(rails, pts, s + 0.04, 0.08, 0.22);
      }
      // contact wire
      ribbon(wire, pts, -0.03, 0.03, CATENARY_Y, 10);
      ribbon(wire, pts, -0.03, 0.03, CATENARY_Y + 1.1, 10);
    }
    // masts between and outside the tracks every 50 m near the corridor
    for (let x = -600; x < 900; x += 50) {
      const z0 = zAt(TRACKS[0], x);
      const z1 = zAt(TRACKS[1], x);
      const mid = (z0 + z1) / 2;
      const half = Math.abs(z1 - z0) / 2 + 3.2;
      for (const s of [-1, 1]) steel.box(x, 3.6, mid + s * half, 0.18, 3.6, 0.18);
      steel.box(x, 7.1, mid, 0.12, 0.12, half);
    }
    for (const r of CITY_DATA.rails) {
      if (r.k !== 'platform' || r.p.length < 3) continue;
      const pts = r.c ? r.p.slice(0, -1) : r.p;
      try {
        polygon(plat, pts, 1.0);
      } catch {
        /* skip */
      }
    }
    return { ballast: ballast.geometry(), rails: rails.geometry(), steel: steel.geometry(), wire: wire.geometry(), plat: plat.geometry() };
  }, []);
  const station = CITY_DATA.stations[0];
  return (
    <group>
      <mesh geometry={geo.ballast} material={m.ballast} receiveShadow />
      <mesh geometry={geo.rails} material={m.rail} />
      <mesh geometry={geo.steel} material={m.steel} castShadow />
      <mesh geometry={geo.wire} material={m.wire} />
      <mesh geometry={geo.plat} material={m.kerb} receiveShadow />
      {station && (
        <Text position={[station.p[0], 6, station.p[1]]} fontSize={2.2} color="#1d4f9a" outlineWidth={0.05} outlineColor="#fff">
          Stasiun {station.n}
        </Text>
      )}
    </group>
  );
}
const zAt = (t: [number, number][], x: number) => {
  for (let i = 1; i < t.length; i++) if (t[i][0] >= x) return t[i - 1][1] + ((x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])) * (t[i][1] - t[i - 1][1]);
  return t[t.length - 1][1];
};

/** Pedestrian bridges: deck, railings and stair towers at the ends. */
function Jpo({ m }: { m: Mats }) {
  const geo = useMemo(() => {
    const g = new GeoBuf();
    for (const j of CITY_DATA.jpo) {
      if (j.k !== 'footway') continue;
      const pts = j.p.map(([x, z]) => [x, z, JPO_Y]);
      ribbon(g, pts, -1.5, 1.5, 0.6, 4);
      for (const s of [-1, 1]) wall(g, pts, s * 1.5, 0, 1.8);
      const e = pts.map((p) => [p[0], p[1], p[2]]);
      ribbon(g, e, -1.5, 1.5, 0, 4);
      for (const p of [j.p[0], j.p[j.p.length - 1]]) g.box(p[0], JPO_Y / 2, p[1], 0.35, JPO_Y / 2, 0.35);
    }
    return g.geometry();
  }, []);
  return <mesh geometry={geo} material={m.steel} castShadow receiveShadow />;
}

/** The Grogol-bound flyover: piers along it, finished deck south of the rail span, nothing yet over the rails (the job). */
function Flyover({ m }: { m: Mats }) {
  const geo = useMemo(() => {
    const g = new GeoBuf();
    const deck = new GeoBuf();
    for (const s of PIERS) {
      const p = deckAt(s);
      const cap = pierCap(s);
      g.box(p.x, (cap - 1.8) / 2, p.z, 1.1, (cap - 1.8) / 2, 1.1, DECK_YAW);
      g.box(p.x, cap - 0.9, p.z, 1.6, 0.9, CAP_HALF, DECK_YAW);
      // bearing plinths
      for (const o of [-4.2, -1.4, 1.4, 4.2]) for (const e of [-1, 1]) g.box(p.x + Math.sin(DECK_YAW + Math.PI / 2) * o + Math.cos(DECK_YAW) * e * 0.9, cap + 0.05, p.z + Math.cos(DECK_YAW + Math.PI / 2) * o - Math.sin(DECK_YAW) * e * 0.9, 0.3, 0.05, 0.3, DECK_YAW);
    }
    // finished deck: girders' outline and slab with parapets, south of the rail span to the ramp down
    const pts: number[][] = [];
    for (let s = SPAN / 2; s <= DECK_S1; s += 5) {
      const p = deckAt(s);
      pts.push([p.x, p.z, deckTop(s)]);
    }
    ribbon(deck, pts, -DECK_W / 2, DECK_W / 2, 0.02, 8);
    for (const sd of [-1, 1]) {
      wall(deck, pts, sd * DECK_W / 2, -GIRDER.h - 0.25, 1.1);
      ribbon(deck, pts, sd * (DECK_W / 2 - 0.3), sd * (DECK_W / 2), 1.1, 4);
    }
    ribbon(
      deck,
      pts.map((p) => [p[0], p[1], p[2] - GIRDER.h - 0.25]),
      -DECK_W / 2,
      DECK_W / 2,
      0,
      8,
    );
    // ramp start north: the abutment wall where the deck will rise
    const n0 = deckAt(DECK_S0 + 4);
    deck.box(n0.x, 0.6, n0.z, 0.4, 0.6, DECK_W / 2, DECK_YAW);
    return { piers: g.geometry(), deck: deck.geometry() };
  }, []);
  return (
    <group>
      <mesh geometry={geo.piers} material={m.concreteNew} castShadow receiveShadow />
      <mesh geometry={geo.deck} material={m.concrete} castShadow receiveShadow />
    </group>
  );
}

/** The work zone: lift plan box, water barriers closing the lane, signs. */
function WorkZone({ m }: { m: Mats }) {
  const geo = useMemo(() => {
    const g = new GeoBuf();
    // water barriers in rows across the closed lane: behind the escort's rear car and ahead towards the crossing
    const end = routeLength();
    for (const back of [80, -26]) {
      const p = routeAt(end - back);
      const yaw = p.heading; // the row runs across the road: local x across
      for (let t = -9; t <= 9; t += 2) {
        g.colour = Math.round(t / 2) % 2 ? [0.95, 0.95, 0.93] : [0.93, 0.4, 0.08];
        g.box(p.x + Math.cos(yaw) * t, 0.45, p.z - Math.sin(yaw) * t, 0.95, 0.45, 0.3, yaw);
      }
    }
    return g.geometry();
  }, []);
  // lift plan box on the road: outrigger square 16 × 16 m around the spot
  const h = WORK_SPOT.heading;
  return (
    <group>
      <mesh geometry={geo} material={m.barrier} castShadow />
      <group position={[WORK_SPOT.x, 0.08, WORK_SPOT.z]} rotation={[0, h, 0]}>
        {[
          [0, 8.2, 16.6, 0.25],
          [0, -8.2, 16.6, 0.25],
          [8.2, 0, 0.25, 16.6],
          [-8.2, 0, 0.25, 16.6],
        ].map(([x, z, w, d], i) => (
          <mesh key={i} position={[x, 0, z]} rotation={[-Math.PI / 2, 0, 0]} material={m.yellow}>
            <planeGeometry args={[w, d]} />
          </mesh>
        ))}
        <Text position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, Math.PI]} fontSize={1.6} color="#ffd21a" outlineWidth={0.04} outlineColor="#222">
          LIFT PLAN
        </Text>
      </group>
      {/* labels turn to face the camera */}
      <Billboard position={[TRAILERS[0].x, 7, TRAILERS[0].z - 6]}>
        <Text fontSize={1.4} color="#ffd21a" outlineWidth={0.05} outlineColor="#222">
          Girder PCU 30 m
        </Text>
      </Billboard>
      <Billboard position={[DECK.x, 14, DECK.z]}>
        <Text fontSize={2} color="#ffd21a" outlineWidth={0.05} outlineColor="#222">
          Bentang rel KRL (30 m)
        </Text>
      </Billboard>
    </group>
  );
}

function Street() {
  const trees = useMemo<TreeAt[]>(() => STREET.filter((s) => s.k === 'tree').map((s) => ({ x: s.x, z: s.z, h: 0, s: (3.8 + (s.c % 3)) / 4.6, r: s.yaw })), []);
  return <LeafTrees trees={trees} />;
}

export function City() {
  const m = useMemo(materials, []);
  void useCanvasTexture;
  if (PUSAT)
    return (
      <group>
        <GroundAndAreas m={m} />
        <Roads m={m} />
        <Buildings m={m} />
        <PusatExtras m={m} />
      </group>
    );
  return (
    <group>
      <GroundAndAreas m={m} />
      <Roads m={m} />
      <Buildings m={m} />
      <Railway m={m} />
      <Jpo m={m} />
      <Flyover m={m} />
      <WorkZone m={m} />
      <Street />
      <CityVehicles />
    </group>
  );
}
