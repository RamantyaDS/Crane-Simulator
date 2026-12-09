// Moving and parked things of the city: the escort (Patwal motorbike, pilot and rear cars with light bars, the two
// counterweight trucks), the girder trailers with their tractors, parked cars, angkot, motorbikes and carts along the
// kerbs, street lamps, the KRL trains and the level crossing barriers.
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CITY_DATA, STREET, TRAILERS, TRAILER_LEN, type StreetKind } from '../../sim/city';
import { crossingS, cv, trackAt } from '../../sim/convoy';
import { SPEC } from '../../sim/spec';
import { cr } from '../../store';
import { Bake } from '../Bake';
import { Box, M } from '../parts';
import { GeoBuf } from './cityGeo';

const V = {
  body: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.4 }),
  white: new THREE.MeshStandardMaterial({ color: '#f2f3f1', metalness: 0.3, roughness: 0.35 }),
  police: new THREE.MeshStandardMaterial({ color: '#1f2c4d', metalness: 0.2, roughness: 0.6 }),
  blue: new THREE.MeshStandardMaterial({ color: '#0a2a8a', emissive: '#2a5cff', emissiveIntensity: 0 }),
  red: new THREE.MeshStandardMaterial({ color: '#7a0a0a', emissive: '#ff2a1a', emissiveIntensity: 0 }),
  amber: new THREE.MeshStandardMaterial({ color: '#7a4a0a', emissive: '#ffa21a', emissiveIntensity: 0 }),
  sign: new THREE.MeshStandardMaterial({ color: '#ffd21a', roughness: 0.5 }),
  cw: new THREE.MeshStandardMaterial({ color: '#33373b', metalness: 0.3, roughness: 0.65 }),
  bed: new THREE.MeshStandardMaterial({ color: '#59616a', metalness: 0.5, roughness: 0.5 }),
  cab: new THREE.MeshStandardMaterial({ color: '#e9ebe8', metalness: 0.3, roughness: 0.35 }),
  cabRed: new THREE.MeshStandardMaterial({ color: '#b01e1e', metalness: 0.3, roughness: 0.4 }),
  stripe: new THREE.MeshStandardMaterial({ color: '#f5e6b0', roughness: 0.5 }),
  barrier: new THREE.MeshStandardMaterial({ color: '#d42a1f', roughness: 0.5 }),
  barrierW: new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.5 }),
};

/** One vehicle shape per kind, coloured by vertex (body white, tinted per instance; glass, tyres and trim dark). */
function shape(k: StreetKind) {
  const g = new GeoBuf();
  const W: [number, number, number] = [1, 1, 1];
  const dark: [number, number, number] = [0.12, 0.13, 0.15];
  const tyre: [number, number, number] = [0.06, 0.06, 0.06];
  const set = (c: [number, number, number]) => (g.colour = c);
  if (k === 'car') {
    set(tyre);
    for (const x of [-0.75, 0.75]) for (const z of [-1.35, 1.4]) g.box(x, 0.32, z, 0.12, 0.32, 0.32);
    set(W);
    g.box(0, 0.72, 0, 0.88, 0.38, 2.2);
    g.box(0, 1.28, -0.25, 0.8, 0.2, 1.3);
    set(dark);
    g.box(0, 1.2, -0.2, 0.82, 0.16, 1.35);
    g.box(0, 0.6, 2.21, 0.6, 0.12, 0.02);
  } else if (k === 'angkot') {
    set(tyre);
    for (const x of [-0.7, 0.7]) for (const z of [-1.3, 1.45]) g.box(x, 0.3, z, 0.12, 0.3, 0.3);
    set(W);
    g.box(0, 1.05, 0, 0.82, 0.75, 2.2);
    set(dark);
    g.box(0, 1.35, 0.15, 0.84, 0.3, 1.8);
    g.box(0, 1.35, 2.21, 0.7, 0.3, 0.02);
    set([0.9, 0.9, 0.9]);
    g.box(0, 1.85, -0.3, 0.7, 0.05, 1.4); // roof rack
  } else if (k === 'moto') {
    set(tyre);
    for (const z of [-0.6, 0.65]) g.box(0, 0.3, z, 0.06, 0.3, 0.3);
    set(W);
    g.box(0, 0.6, 0, 0.18, 0.18, 0.7);
    set(dark);
    g.box(0, 0.85, -0.2, 0.16, 0.06, 0.4);
    g.box(0, 1.0, 0.55, 0.32, 0.03, 0.03);
  } else if (k === 'gerobak') {
    set([0.45, 0.3, 0.18]);
    g.box(0, 0.85, 0, 0.45, 0.35, 0.75);
    set(W);
    g.box(0, 1.9, 0, 0.55, 0.04, 0.85);
    set(dark);
    for (const x of [-0.42, 0.42]) for (const z of [-0.7, 0.7]) g.box(x, 1.35, z, 0.025, 0.55, 0.025);
    g.box(0, 0.25, -0.5, 0.5, 0.25, 0.05);
  } else if (k === 'lamp') {
    set([0.55, 0.57, 0.6]);
    g.box(0, 4.5, 0, 0.09, 4.5, 0.09);
    g.box(0.9, 8.9, 0, 0.9, 0.05, 0.05);
    set([0.85, 0.85, 0.8]);
    g.box(1.75, 8.8, 0, 0.35, 0.08, 0.18);
    // the lamp arm reaches over the road (the item is on the median side, facing the traffic)
  }
  return g.geometry();
}

const PAL: Record<string, string[]> = {
  car: ['#f4f4f2', '#1d1f22', '#9aa0a6', '#7b1414', '#c9c9c4', '#23395d', '#5a5f63', '#e8e4d8'],
  angkot: ['#4fa3d9', '#4fa3d9', '#2f8f4a', '#d42f2f', '#e4b81f', '#4fa3d9', '#d6d6d0', '#c14b2a'],
  moto: ['#1b1b1b', '#c81e1e', '#1d4fa3', '#f2f2f2', '#2b2b2b', '#e05a14', '#3a3a3a', '#7a7a7a'],
  gerobak: ['#2f7d4a', '#2a6fb5', '#c13b2b', '#d9a51f', '#2f7d4a', '#2a6fb5', '#c13b2b', '#d9a51f'],
  lamp: ['#ffffff'],
};

function Parked() {
  const meshes = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    for (const k of ['car', 'angkot', 'moto', 'gerobak', 'lamp'] as StreetKind[]) {
      const items = STREET.filter((s) => s.k === k);
      if (!items.length) continue;
      const im = new THREE.InstancedMesh(shape(k), V.body, items.length);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const col = new THREE.Color();
      items.forEach((it, i) => {
        // lamps stand on the median and lean their arm over the road: local +x towards the kerb
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.yaw + (k === 'lamp' ? Math.PI : 0));
        m.compose(new THREE.Vector3(it.x, 0, it.z), q, new THREE.Vector3(1, 1, 1));
        im.setMatrixAt(i, m);
        im.setColorAt(i, col.set(PAL[k][it.c % PAL[k].length]));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      out.push(im);
    }
    return out;
  }, []);
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}

/** Light bar with flashing blue and red (Patwal / escort). */
function LightBar({ y, w }: { y: number; w: number }) {
  return (
    <group position={[0, y, 0]}>
      <Box s={[w, 0.12, 0.3]} m={M.black} />
      <Box s={[w * 0.45, 0.14, 0.26]} m={V.blue} position={[-w * 0.25, 0.04, 0]} />
      <Box s={[w * 0.45, 0.14, 0.26]} m={V.red} position={[w * 0.25, 0.04, 0]} />
    </group>
  );
}

function Suv({ label }: { label: string }) {
  return (
    <group>
      {[-0.82, 0.82].map((x) => [-1.5, 1.55].map((z) => <Box key={`${x}${z}`} s={[0.3, 0.72, 0.72]} m={M.rubber} position={[x, 0.36, z]} />))}
      <Box s={[1.85, 0.85, 4.75]} r={0.12} m={V.white} position={[0, 0.95, 0]} />
      <Box s={[1.75, 0.75, 3.0]} r={0.12} m={V.white} position={[0, 1.7, -0.35]} />
      <Box s={[1.78, 0.5, 2.9]} m={M.glassDark} position={[0, 1.72, -0.3]} />
      <Box s={[1.9, 0.18, 4.8]} m={V.police} position={[0, 0.9, 0]} />
      <LightBar y={2.12} w={1.3} />
      {/* escort board on the roof */}
      <group position={[0, 2.55, -1.4]}>
        <Box s={[1.7, 0.55, 0.06]} m={V.sign} />
        <Text position={[0, 0, -0.04]} rotation={[0, Math.PI, 0]} fontSize={0.2} color="#111" anchorX="center" anchorY="middle">
          {label}
        </Text>
        <Text position={[0, 0, 0.04]} fontSize={0.2} color="#111" anchorX="center" anchorY="middle">
          {label}
        </Text>
      </group>
    </group>
  );
}

function Patwal() {
  return (
    <group>
      {[-0.7, 0.75].map((z) => (
        <Box key={z} s={[0.14, 0.64, 0.64]} m={M.rubber} position={[0, 0.32, z]} />
      ))}
      <Box s={[0.42, 0.45, 1.5]} r={0.08} m={V.white} position={[0, 0.75, 0]} />
      <Box s={[0.7, 0.5, 0.35]} m={V.white} position={[0, 1.1, 0.65]} />
      {/* rider */}
      <Box s={[0.45, 0.65, 0.35]} m={V.police} position={[0, 1.35, -0.15]} />
      <Box s={[0.3, 0.3, 0.3]} r={0.12} m={V.white} position={[0, 1.85, -0.1]} />
      <Box s={[0.12, 0.12, 0.12]} m={V.blue} position={[-0.2, 1.4, -0.75]} />
      <Box s={[0.12, 0.12, 0.12]} m={V.red} position={[0.2, 1.4, -0.75]} />
    </group>
  );
}

/** Counterweight truck: cab, flatbed, slabs of the crane's counterweight (gone once fitted). */
function CwTruck({ i }: { i: number }) {
  const slabs = useRef<THREE.Group>(null);
  useFrame(() => {
    // each truck brings half of the 360 t: its slabs go as the crane takes them
    const fitted = cr.cw / (SPEC.counterweights[SPEC.counterweights.length - 1] || 1);
    slabs.current!.visible = fitted < (i + 1) * 0.5 - 0.01;
  });
  return (
    <group>
      {[-1.0, 1.0].map((x) => [-4.2, -2.8, 3.6].map((z) => <Box key={`${x}${z}`} s={[0.4, 1.0, 1.0]} m={M.rubber} position={[x, 0.5, z]} />))}
      <Box s={[2.5, 2.5, 2.1]} r={0.1} m={V.cabRed} position={[0, 1.9, 4.9]} />
      <Box s={[2.4, 0.9, 0.05]} m={M.glassDark} position={[0, 2.5, 5.96]} />
      <Box s={[2.5, 0.35, 9.4]} m={V.bed} position={[0, 1.25, -1.0]} />
      <group ref={slabs}>
        {[0, 1, 2].map((k) => (
          <Box key={k} s={[2.3, 0.75, 2.6]} m={V.cw} position={[0, 1.8 + k * 0.78, -1.3]} />
        ))}
        {[0, 1].map((k) => (
          <Box key={k} s={[2.3, 0.75, 2.4]} m={V.cw} position={[0, 1.8 + k * 0.78, -4.2]} />
        ))}
      </group>
      <Box s={[2.5, 0.25, 0.05]} m={V.stripe} position={[0, 1.2, -5.72]} />
      <group position={[0, 3.55, 4.9]}>
        <Box s={[0.9, 0.14, 0.25]} m={V.amber} />
      </group>
    </group>
  );
}

function Escort() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const on = (t * 2.6) % 1 < 0.5;
    V.blue.emissiveIntensity = on ? 3 : 0.15;
    V.red.emissiveIntensity = on ? 0.15 : 3;
    V.amber.emissiveIntensity = (t * 1.6) % 1 < 0.5 ? 2.5 : 0.2;
    cv.cars.forEach((c, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.position.set(c.x, 0, c.z);
      g.rotation.y = c.heading;
    });
  });
  let cw = 0;
  return (
    <>
      {cv.cars.map((c, i) => (
        <group key={i} ref={(g) => (refs.current[i] = g)}>
          <Bake>{c.kind === 'patwal' ? <Patwal /> : c.kind === 'cw' ? <CwTruck i={cw++} /> : <Suv label={c.kind === 'pilot' ? 'PENGAWALAN · IKUTI SAYA' : 'AWAS MUATAN BERAT'} />}</Bake>
        </group>
      ))}
    </>
  );
}

/** Lowbed trailers with a prime mover at the front (east): the girders rest on the decks. */
function Trailers() {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    ref.current!.visible = cv.trailersIn;
  });
  return (
    <group ref={ref}>
      {TRAILERS.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]} rotation={[0, t.yaw, 0]}>
          <Bake>
            {/* deck along local x */}
            <Box s={[TRAILER_LEN, 0.35, 4.4]} m={V.bed} position={[0, 1.27, 0]} />
            {Array.from({ length: 6 }, (_, k) => [-1.25, 1.25].map((z) => <Box key={`${k}${z}`} s={[0.9, 0.9, 0.5]} m={M.rubber} position={[-TRAILER_LEN / 2 + 1.5 + k * 1.5, 0.45, z]} />))}
            {Array.from({ length: 4 }, (_, k) => [-1.25, 1.25].map((z) => <Box key={`f${k}${z}`} s={[0.9, 0.9, 0.5]} m={M.rubber} position={[TRAILER_LEN / 2 - 6 + k * 1.5, 0.45, z]} />))}
            {/* timber packers under the girders */}
            {[-11, 11].map((x) => (
              <Box key={x} s={[0.4, 0.12, 3.5]} m={M.wood} position={[x, 1.48, 0]} />
            ))}
            {/* prime mover */}
            <group position={[TRAILER_LEN / 2 + 3.5, 0, 0]}>
              {[-1.1, 1.1].map((z) => [-1.6, 0, 2.6].map((x) => <Box key={`${x}${z}`} s={[1.05, 1.05, 0.45]} m={M.rubber} position={[x, 0.52, z]} />))}
              <Box s={[6.5, 0.5, 2.5]} m={M.grey} position={[0.3, 1.25, 0]} />
              <Box s={[2.3, 2.6, 2.5]} r={0.1} m={V.cab} position={[2.6, 2.6, 0]} />
              <Box s={[0.05, 1.0, 2.3]} m={M.glassDark} position={[3.76, 3.1, 0]} />
              <Box s={[0.9, 0.14, 0.25]} m={V.amber} position={[2.6, 4.0, 0]} />
            </group>
          </Bake>
        </group>
      ))}
    </group>
  );
}

/** KRL commuter trains: stainless cars with the red and yellow band, drawn as instances along their track. */
function Trains() {
  const im = useMemo(() => {
    const g = new GeoBuf();
    const steel: [number, number, number] = [0.84, 0.86, 0.88];
    g.colour = [0.1, 0.1, 0.1];
    for (const z of [-7, 7]) g.box(0, 0.5, z, 1.1, 0.4, 1.4); // bogies
    g.colour = steel;
    g.box(0, 2.25, 0, 1.43, 1.35, 9.8);
    g.colour = [0.12, 0.14, 0.17];
    g.box(0, 2.65, 0, 1.45, 0.5, 9.0); // window band
    g.colour = [0.8, 0.1, 0.1];
    g.box(0, 1.55, 0, 1.46, 0.18, 9.81);
    g.colour = [0.95, 0.75, 0.1];
    g.box(0, 1.33, 0, 1.46, 0.05, 9.81);
    g.colour = [0.55, 0.57, 0.6];
    g.box(0, 3.68, 0, 1.2, 0.1, 9.4); // roof
    g.box(0, 3.9, 3, 0.6, 0.12, 1.2); // pantograph base
    g.colour = [0.2, 0.2, 0.2];
    g.box(0, 4.6, 3, 0.05, 0.6, 0.05);
    g.box(0, 5.2, 3, 0.8, 0.03, 0.12);
    const m = new THREE.InstancedMesh(g.geometry(), V.body, 24);
    m.count = 0;
    m.castShadow = true;
    m.frustumCulled = false;
    return m;
  }, []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1), up: new THREE.Vector3(0, 1, 0) }), []);
  useFrame(() => {
    let n = 0;
    for (const t of cv.trains) {
      for (let k = 0; k < t.cars && n < 24; k++) {
        const s = t.head - t.dir * (k * 20 + 10);
        const p = trackAt(t.track, s);
        tmp.q.setFromAxisAngle(tmp.up, Math.atan2(p.dx, p.dz));
        tmp.m.compose(tmp.v.set(p.x, 0.22, p.z), tmp.q, tmp.one);
        im.setMatrixAt(n++, tmp.m);
      }
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={im} />;
}

/** Level crossing barriers on the roads over the tracks: down while a train is near. */
function Barriers() {
  const arms = useMemo(() => {
    const out: { x: number; z: number; yaw: number; len: number }[] = [];
    for (const [px, pz] of CITY_DATA.levelX) {
      // the road through this crossing point
      let best: { dx: number; dz: number; w: number } | null = null;
      let bd = 2;
      for (const r of CITY_DATA.roads) {
        if (r.k === 'construction' || r.b) continue;
        for (let i = 1; i < r.p.length; i++) {
          const [ax, az] = r.p[i - 1];
          const [bx, bz] = r.p[i];
          const L = Math.hypot(bx - ax, bz - az) || 1;
          const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / (L * L)));
          const d = Math.hypot(ax + (bx - ax) * t - px, az + (bz - az) * t - pz);
          if (d < bd) (bd = d), (best = { dx: (bx - ax) / L, dz: (bz - az) / L, w: r.w });
        }
      }
      if (!best) continue;
      for (const s of [-1, 1]) {
        // pivot at the road's right edge, 4 m back from the crossing, the arm across the road
        const bx = px + best.dx * s * 4 - best.dz * (best.w / 2 + 0.6);
        const bz = pz + best.dz * s * 4 + best.dx * (best.w / 2 + 0.6);
        out.push({ x: bx, z: bz, yaw: Math.atan2(-best.dx, -best.dz) + Math.PI / 2, len: best.w + 0.4 });
      }
    }
    return out;
  }, []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#600', emissive: '#ff2010', emissiveIntensity: 0 }), []);
  const down = useRef(0);
  useFrame(({ clock }, dt) => {
    down.current += Math.sign((cv.gate ? 1 : 0) - down.current) * Math.min(Math.abs((cv.gate ? 1 : 0) - down.current), dt * 0.4);
    for (const g of refs.current) if (g) g.rotation.z = (1 - down.current) * (Math.PI / 2) * 0.95;
    lamp.emissiveIntensity = cv.gate && (clock.elapsedTime * 2) % 1 < 0.5 ? 3 : 0;
  });
  return (
    <>
      {arms.map((a, i) => (
        <group key={i} position={[a.x, 0, a.z]} rotation={[0, a.yaw, 0]}>
          <Box s={[0.35, 1.2, 0.35]} m={V.barrierW} position={[0, 0.6, 0]} />
          <Box s={[0.25, 0.25, 0.1]} m={lamp} position={[0, 1.6, 0.2]} />
          <group ref={(g) => (refs.current[i] = g)} position={[0, 1.05, 0]}>
            {Array.from({ length: Math.ceil(a.len / 1.2) }, (_, k) => (
              <Box key={k} s={[1.2, 0.12, 0.08]} m={k % 2 ? V.barrierW : V.barrier} position={[0.6 + k * 1.2, 0, 0]} />
            ))}
          </group>
        </group>
      ))}
    </>
  );
}

export function CityVehicles() {
  void crossingS;
  return (
    <>
      <Parked />
      <Escort />
      <Trailers />
      <Trains />
      <Barriers />
    </>
  );
}
