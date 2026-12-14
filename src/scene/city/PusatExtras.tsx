// Central Jakarta extras over the shared city scene: the LRT/KRL viaducts where OSM has them elevated, rows of
// trees along the protocol roads (Sudirman, Thamrin, Gatot Subroto…), signal poles, the five job sites' props
// (trailers, piers, the tower crane foundation, the JPO towers, the wreck, cones) and a beacon over the chosen job.
import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { JOBS, PUSAT_DATA, type Prop } from '../../sim/pusat';
import { job } from '../../sim/jobs';
import { LeafTrees, type TreeAt } from '../treeKit';
import { GeoBuf, ribbon, wall } from './cityGeo';
import type { Mats } from './City';
import { Traffic } from './Traffic';

const PROP_COL: Record<Prop['k'], string> = {
  concrete: '#b9b5ab',
  steel: '#6f7880',
  trailer: '#3b3f44',
  barrier: '#d9d9d2',
  container: '#2f5d8c',
  truck: '#c94a3a',
  hoarding: '#2f6f5a',
  cone: '#ff6a00',
};

function Props() {
  const meshes = useMemo(() => {
    const byK = new Map<string, THREE.Matrix4[]>();
    const o = new THREE.Object3D();
    for (const j of JOBS)
      for (const p of j.props) {
        o.position.set(p.x, (p.y0 + p.y1) / 2, p.z);
        o.rotation.set(0, p.yaw, 0);
        o.scale.set(p.hx * 2, p.y1 - p.y0, p.hz * 2);
        o.updateMatrix();
        (byK.get(p.k) ?? byK.set(p.k, []).get(p.k)!).push(o.matrix.clone());
      }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const cone = new THREE.ConeGeometry(0.5, 1, 10);
    cone.translate(0, 0, 0);
    return [...byK.entries()].map(([k, list]) => {
      const im = new THREE.InstancedMesh(k === 'cone' ? cone : geo, new THREE.MeshStandardMaterial({ color: PROP_COL[k as Prop['k']], roughness: 0.7, metalness: k === 'steel' || k === 'trailer' ? 0.4 : 0 }), list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = im.receiveShadow = true;
      im.computeBoundingSphere();
      return im;
    });
  }, []);
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}

/** Elevated rails (LRT Jabodebek, KRL viaducts): deck, parapets and piers. */
function Viaducts({ m }: { m: Mats }) {
  const geo = useMemo(() => {
    const deck = new GeoBuf();
    const piers = new GeoBuf();
    for (const r of PUSAT_DATA.rails) {
      if (!(r as unknown as { b: number }).b) continue;
      const H = r.k === 'light_rail' ? 13 : 8;
      const pts = r.p.map(([x, z]) => [x, z, H]);
      ribbon(deck, pts, -4.2, 4.2, 0, 8);
      for (const sgn of [-1, 1]) wall(deck, pts, sgn * 4.2, -1.6, 1.1);
      ribbon(deck, pts.map((p) => [p[0], p[1], p[2] - 1.6]), -4.2, 4.2, 0, 8);
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        const [ax, az] = pts[i - 1];
        const [bx, bz] = pts[i];
        const L = Math.hypot(bx - ax, bz - az);
        const yaw = Math.atan2(-(bz - az), bx - ax);
        for (let t = (30 - acc) % 30; t < L; t += 30) {
          const f = t / L;
          piers.box(ax + (bx - ax) * f, (H - 1.6) / 2, az + (bz - az) * f, 0.9, (H - 1.6) / 2, 1.3, yaw);
        }
        acc = (acc + L) % 30;
      }
    }
    return { deck: deck.geometry(), piers: piers.geometry() };
  }, []);
  return (
    <group>
      <mesh geometry={geo.deck} material={m.concreteNew} castShadow receiveShadow />
      <mesh geometry={geo.piers} material={m.concrete} castShadow receiveShadow />
    </group>
  );
}

const BOULEVARD = /Sudirman|Thamrin|Gatot Subroto|Rasuna|Satrio|Merdeka|Imam Bonjol|Diponegoro|Kebon Sirih|Wahid Hasyim/;
/** Trees every ~14 m along both kerbs of the big roads (not on bridges), kept off the job sites. */
function Trees() {
  const trees = useMemo<TreeAt[]>(() => {
    const out: TreeAt[] = [];
    const busy = JOBS.map((j) => j.zone);
    for (const r of PUSAT_DATA.roads) {
      if (!BOULEVARD.test(r.n) || r.b) continue;
      let acc = 0;
      for (let i = 1; i < r.p.length; i++) {
        const [ax, az] = r.p[i - 1];
        const [bx, bz] = r.p[i];
        const L = Math.hypot(bx - ax, bz - az);
        const nx = -(bz - az) / (L || 1);
        const nz = (bx - ax) / (L || 1);
        for (let t = (20 - acc) % 20; t < L; t += 20) {
          const f = t / L;
          for (const s of [-1, 1]) {
            const x = ax + (bx - ax) * f + nx * s * (r.w / 2 + 2.2);
            const z = az + (bz - az) * f + nz * s * (r.w / 2 + 2.2);
            if (busy.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 25)) continue;
            const h = Math.sin(x * 12.9 + z * 78.2) * 43758.5;
            out.push({ x, z, h: 0, s: 0.8 + (h - Math.floor(h)) * 0.5, r: h });
          }
        }
        acc = (acc + L) % 20;
      }
    }
    return out.slice(0, 1600);
  }, []);
  return <LeafTrees trees={trees} />;
}

/** A tall beacon over the chosen job's crane stand, with its name. */
function Beacon() {
  const g = useRef<THREE.Group>(null);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffb21a', transparent: true, opacity: 0.35, depthWrite: false }), []);
  useFrame(({ clock }) => {
    const j = JOBS.find((x) => x.id === job.active);
    g.current!.visible = !!j;
    if (!j) return;
    g.current!.position.set(j.zone.x, 0, j.zone.z);
    mat.opacity = 0.25 + 0.12 * Math.sin(clock.elapsedTime * 3);
  });
  const j = JOBS.find((x) => x.id === job.active);
  return (
    <group ref={g}>
      <mesh material={mat} position={[0, 40, 0]}>
        <cylinderGeometry args={[2.2, 2.2, 80, 16, 1, true]} />
      </mesh>
      <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
        <ringGeometry args={[j?.zone.r ?? 30, (j?.zone.r ?? 30) + 0.8, 64]} />
      </mesh>
      <Billboard position={[0, 84, 0]}>
        <Text fontSize={5} color="#ffd21a" outlineWidth={0.25} outlineColor="#222">
          {j?.name ?? ''}
        </Text>
      </Billboard>
    </group>
  );
}

export function PusatExtras({ m }: { m: Mats }) {
  return (
    <group>
      <Viaducts m={m} />
      <Trees />
      <Props />
      <Beacon />
      <Traffic />
    </group>
  );
}
