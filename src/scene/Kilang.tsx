// The refinery mission's set (?misi=kilang): crane mats the crew lays over the pad and walkway, the double boom being
// assembled on its cribbing (sections waiting beside it, the boom drawn out section by section), the AI tailing crane
// holding the reactor's foot, and the lift-plan marks.
import { Text } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { upperToWorld } from '../sim/crane';
import { MAT_ZONE, TAIL, kl, spot, tailHeadY } from '../sim/kilang';
import { SPEC } from '../sim/spec';
import { cr } from '../store';
import { Bake } from './Bake';
import { Lat, setBoomClip } from './Sany';
import { Box, Cyl, M } from './parts';

const STEEL = new THREE.MeshStandardMaterial({ color: '#5d6166', metalness: 0.6, roughness: 0.55 });
const TIMBER = new THREE.MeshStandardMaterial({ color: '#7a5634', roughness: 0.92 });
const TAILY = new THREE.MeshStandardMaterial({ color: '#f0c419', metalness: 0.3, roughness: 0.45 });
const TAILW = new THREE.MeshStandardMaterial({ color: '#ecebe4', metalness: 0.2, roughness: 0.45 });
const ROPE = new THREE.MeshStandardMaterial({ color: '#b4b9be', metalness: 0.7, roughness: 0.35 });
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const BOOM_LEN = SPEC.boomMax + SPEC.headLen;

/** Mat tiles over the zone for the chosen kind: [x, z, sx, sy, sz] each, south to north (the order they go down). */
function tiles(kind: string): [number, number, number, number, number][] {
  const Z = MAT_ZONE;
  const out: [number, number, number, number, number][] = [];
  const fill = (wx: number, wz: number, h: number) => {
    for (let z = Z.z0 + wz / 2; z < Z.z1; z += wz) for (let x = Z.x0 + wx / 2; x < Z.x1; x += wx) out.push([x, z, wx - 0.05, h, wz - 0.05]);
  };
  if (kind === 'kayu') fill(6, 1.2, 0.3);
  else if (kind === 'baja1') fill(12, 2.5, 0.2);
  else if (kind === 'baja2') {
    fill(12, 2.5, 0.2);
    // the top layer across the bottom one: laid after it, row by row
    const n = out.length;
    for (let z = Z.z0 + 6; z < Z.z1; z += 12) for (let x = Z.x0 + 1.25; x < Z.x1; x += 2.5) out.push([x, z, 2.45, 0.2, 11.95]);
    for (let i = n; i < out.length; i++) out[i][3] = -out[i][3]; // marks the top layer (negative height)
  }
  return out;
}

function Mats() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const kind = useRef<string | null>(null);
  const list = useRef<ReturnType<typeof tiles>>([]);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  useFrame(() => {
    const im = ref.current!;
    if (kl.mat !== kind.current) {
      kind.current = kl.mat;
      list.current = kl.mat && kl.mat !== 'none' ? tiles(kl.mat) : [];
      im.material = kl.mat === 'kayu' ? TIMBER : STEEL;
      list.current.forEach(([x, z, sx, h, sz], i) => {
        const top = h < 0;
        const hh = Math.abs(h);
        im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, (top ? 0.2 : 0) + hh / 2, z), new THREE.Quaternion(), new THREE.Vector3(sx, hh, sz)));
      });
      im.instanceMatrix.needsUpdate = true;
    }
    im.count = Math.floor(list.current.length * (kl.phase === 'rencana' ? 0 : kl.matT));
  });
  return <instancedMesh ref={ref} args={[UNIT, STEEL, 520]} receiveShadow castShadow={false} frustumCulled={false} />;
}

/** Timber cribbing under the lying boom, and the sections still waiting beside it. */
function Assembly() {
  const crib = useRef<THREE.Group>(null);
  const secs = useRef<THREE.Group[]>([]);
  const at = useMemo(() => [18, 36, 54, 72, 90], []);
  const plane = useMemo(() => new THREE.Plane(), []);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.localClippingEnabled = true;
    return () => setBoomClip(null);
  }, [gl]);
  useFrame(() => {
    const lying = cr.angle < SPEC.angleMin + 0.02 && kl.phase !== 'jalan' && kl.phase !== 'angkat' && kl.phase !== 'selesai';
    crib.current!.visible = lying;
    // where the boom points, on the ground
    const p0 = upperToWorld(cr, 0, 0, SPEC.pin.z);
    const p1 = upperToWorld(cr, 0, 0, SPEC.pin.z + 10);
    const dx = (p1.x - p0.x) / 10;
    const dz = (p1.z - p0.z) / 10;
    if (lying) {
      crib.current!.position.set(p0.x, 0, p0.z);
      crib.current!.rotation.y = Math.atan2(dx, dz);
    }
    // assembled so far: the foot section is there from the start
    const building = kl.phase === 'rencana' || kl.phase === 'pasang' || kl.phase === 'rakit';
    if (building) {
      const reach = 10 + (kl.phase === 'rakit' ? kl.boomT : 0) * (BOOM_LEN + 6 - 10);
      plane.normal.set(-dx, 0, -dz);
      plane.constant = dx * (p0.x + dx * reach) + dz * (p0.z + dz * reach);
      setBoomClip(plane);
    } else setBoomClip(null);
    const waiting = building ? Math.ceil((1 - (kl.phase === 'rakit' ? kl.boomT : 0)) * secs.current.length) : 0;
    secs.current.forEach((g, i) => g && (g.visible = i < waiting));
  });
  const crH = (d: number) => SPEC.pin.y + d * Math.sin(-Math.asin((SPEC.pin.y - 2.4) / BOOM_LEN)) - 2.1;
  return (
    <>
      <group ref={crib}>
        <Bake>
          {at.map((d) => (
            <group key={d} position={[0, 0, d]}>
              {Array.from({ length: Math.max(1, Math.round(crH(d) / 0.3)) }, (_, k) => (
                <Box key={k} s={k % 2 ? [15, 0.3, 1.2] : [1.2, 0.3, 4]} m={TIMBER} position={[0, 0.15 + k * 0.3, 0]} />
              ))}
            </group>
          ))}
        </Bake>
      </group>
      {/* lattice sections on their stands east of the boom line, picked up one by one */}
      {Array.from({ length: 6 }, (_, i) => (
        <group key={i} ref={(el) => el && (secs.current[i] = el)} position={[17 + (i % 3) * 5.5, 2.4 + Math.floor(i / 3) * 4.4, -200 - 0]} rotation={[0, 0, 0]}>
          <Lat len={12} w0={4.2} position={[0, 0, -6]} />
        </group>
      ))}
    </>
  );
}

/** The AI tailing crane: crawlers, house, a 44 m yellow lattice boom slewing to its head over the foot, the rope and the
 *  tailing frame on the reactor's foot. */
function TailCrane() {
  const upper = useRef<THREE.Group>(null);
  const boom = useRef<THREE.Group>(null);
  const rope = useRef<THREE.Mesh>(null);
  const hook = useRef<THREE.Group>(null);
  const a = useMemo(() => new THREE.Vector3(), []);
  const b = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const T = kl.tail;
    const slew = Math.atan2(T.x - TAIL.x, T.z - TAIL.z);
    upper.current!.rotation.y = slew;
    const r = Math.hypot(T.x - TAIL.x, T.z - TAIL.z);
    const ang = Math.acos(Math.min(0.99, Math.max(0.1, (r - TAIL.pinZ) / TAIL.boom)));
    boom.current!.rotation.x = -ang;
    const hy = tailHeadY(T.x, T.z);
    a.set(T.x, hy - 1.2, T.z);
    b.set(T.x, T.y + 2.4, T.z);
    const m = rope.current!;
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.scale.set(1, Math.max(0.1, a.distanceTo(b)), 1);
    hook.current!.position.set(T.x, T.y, T.z);
    hook.current!.rotation.y = slew;
  });
  return (
    <>
      <group position={[TAIL.x, 0, TAIL.z]}>
        <Bake>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 3.6, 0, 0]}>
              <Box s={[1.6, 1.4, 10]} m={M.rubber} position={[0, 0.7, 0]} />
              <Box s={[1.0, 0.6, 8.6]} m={TAILY} position={[0, 1.5, 0]} />
            </group>
          ))}
          <Box s={[6, 1.0, 4]} m={TAILY} position={[0, 1.6, 0]} />
        </Bake>
        <group ref={upper}>
          <Bake>
            <Box s={[5, 2.6, 9]} r={0.15} m={TAILW} position={[0, 3.4, -1.5]} />
            <Box s={[4.6, 3.2, 3]} m={TAILY} position={[0, 3.6, -6.8]} />
            <Box s={[1.6, 2.0, 2.2]} r={0.12} m={M.glass} position={[2.0, 3.9, 2.4]} />
            <Text position={[2.53, 3.6, -1.5]} rotation={[0, Math.PI / 2, 0]} fontSize={0.7} color="#1a1a1a">
              TAILING 2 000 t
            </Text>
          </Bake>
          <group position={[0, TAIL.pinY, TAIL.pinZ]}>
            <group ref={boom}>
              <Lat len={TAIL.boom} w0={2.4} w1={1.6} chord={0.16} lace={0.07} cm={TAILY} />
              <Box s={[2.2, 1.6, 1.6]} m={TAILY} position={[0, 0, TAIL.boom]} />
            </group>
          </group>
        </group>
      </group>
      <mesh ref={rope} geometry={new THREE.CylinderGeometry(0.06, 0.06, 1, 6)} material={ROPE} />
      <group ref={hook}>
        {/* hook block and the tailing frame clamped on the foot */}
        <Box s={[0.9, 1.4, 0.9]} m={TAILY} position={[0, 2.6, 0]} />
        <Box s={[0.5, 1.6, 0.5]} m={M.steel} position={[0, 1.2, 0]} />
        <Box s={[4.2, 0.5, 0.6]} m={M.steel} position={[0, 0.3, 0]} />
      </group>
    </>
  );
}

function LiftPlan() {
  const ring = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff6a00', transparent: true, opacity: 0.85, depthWrite: false }), []);
  const g = useRef<THREE.Group>(null);
  useFrame(() => g.current?.position.set(spot().x, 0.32, spot().z));
  return (
    <group ref={g}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={ring}>
        <ringGeometry args={[1.2, 1.5, 32]} />
      </mesh>
      <Text position={[0, 0.02, -3]} rotation={[-Math.PI / 2, 0, 0]} fontSize={1.3} color="#ff6a00">
        LIFT PLAN MISI KILANG · PUSAT SWING
      </Text>
    </group>
  );
}

const SOCK = new THREE.MeshStandardMaterial({ color: '#ff5a1f', roughness: 0.7, side: THREE.DoubleSide });

/** Wind sock by the lift pad: points downwind, fills out as the wind rises (the crane's own wind runs along (cos 0.6, sin 0.6)). */
function WindSock() {
  const sock = useRef<THREE.Group>(null);
  useFrame(() => {
    const k = Math.min(1, cr.wind / 13);
    const g = sock.current!;
    g.rotation.set(0, Math.atan2(Math.cos(0.6), Math.sin(0.6)), 0);
    g.children[0].rotation.x = (1 - k) * 1.2 + Math.sin(cr.time * 3) * 0.04 * k;
  });
  return (
    <group position={[-16, 0, -96]}>
      <Cyl r={0.08} l={9} m={M.steel} position={[0, 4.5, 0]} />
      <group ref={sock} position={[0, 8.8, 0]}>
        <group>
          <mesh material={SOCK} position={[0, 0, 1.6]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.45, 0.2, 3.2, 12, 1, true]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

export function KilangSet() {
  return (
    <>
      <Mats />
      <Assembly />
      <TailCrane />
      <LiftPlan />
      <WindSock />
    </>
  );
}
