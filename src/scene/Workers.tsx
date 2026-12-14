// The lift crew: a signalman in an orange vest who stands where the operator can see him, beside (never under) the
// load path, and shows the next move with his arms (hoist, lower, swing, boom up/down, stop, emergency stop), with
// the sign written over his head; and two riggers holding tag lines on the load's ends while it flies, standing by
// the load before it is picked. They walk to where they are needed.
import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { tipWorld } from '../sim/crane';
import { SIGN_TEXT, sig, stepSignals, type Sign } from '../sim/signals';
import { cr, toast, useUI } from '../store';

const M = {
  vest: new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.6, emissive: '#3a1800' }),
  vest2: new THREE.MeshStandardMaterial({ color: '#d8ff2a', roughness: 0.6, emissive: '#283000' }),
  suit: new THREE.MeshStandardMaterial({ color: '#2b3a55', roughness: 0.85 }),
  skin: new THREE.MeshStandardMaterial({ color: '#b07a55', roughness: 0.7 }),
  helmetW: new THREE.MeshStandardMaterial({ color: '#f4f4ef', roughness: 0.35 }),
  helmetY: new THREE.MeshStandardMaterial({ color: '#f2c21a', roughness: 0.35 }),
  boot: new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.8 }),
  rope: new THREE.MeshStandardMaterial({ color: '#e8d9a0', roughness: 0.9 }),
};

interface Pose {
  armL: [number, number]; // rotation x (forward −), z (sideways)
  armR: [number, number];
}
/** Arm poses of the hand signals, as the operator sees them (the signalman faces the cab). */
function signPose(s: Sign, t: number): Pose {
  const wob = Math.sin(t * 6) * 0.25;
  switch (s) {
    case 'hoist':
      return { armL: [0, 0.1], armR: [-Math.PI + 0.3 + wob * 0.3, -0.2] }; // forearm up, finger circling
    case 'lower':
      return { armL: [0, 0.1], armR: [-0.4 + wob * 0.2, -0.35] }; // arm down and out, pointing down
    case 'swingL':
      return { armL: [0, Math.PI / 2], armR: [0, -0.1] }; // arm out, pointing the way
    case 'swingR':
      return { armL: [0, 0.1], armR: [0, -Math.PI / 2] };
    case 'boomUp':
      return { armL: [0, 0.1], armR: [-0.2, -Math.PI / 2 - 0.25] }; // arm out, thumb up
    case 'boomDown':
      return { armL: [0, 0.1], armR: [0.2, -Math.PI / 2 + 0.25] };
    case 'stop':
      return { armL: [0, 0.1], armR: [0, -Math.PI / 2 + wob] }; // arm out, palm down, back and forth
    case 'estop':
      return { armL: [0, Math.PI / 2 - wob], armR: [0, -Math.PI / 2 + wob] };
    case 'done':
      return { armL: [0, 0.1], armR: [-Math.PI + 0.4, -0.3] };
    default:
      return { armL: [0, 0.08], armR: [0, -0.08] };
  }
}

function Person({ vest, helmet, refs }: { vest: THREE.Material; helmet: THREE.Material; refs: { root: React.RefObject<THREE.Group>; armL: React.RefObject<THREE.Group>; armR: React.RefObject<THREE.Group>; legL: React.RefObject<THREE.Group>; legR: React.RefObject<THREE.Group> } }) {
  const leg = (r: React.RefObject<THREE.Group>, x: number) => (
    <group ref={r} position={[x, 0.9, 0]}>
      <mesh material={M.suit} position={[0, -0.42, 0]} castShadow>
        <boxGeometry args={[0.17, 0.84, 0.2]} />
      </mesh>
      <mesh material={M.boot} position={[0, -0.86, 0.05]}>
        <boxGeometry args={[0.18, 0.12, 0.3]} />
      </mesh>
    </group>
  );
  const arm = (r: React.RefObject<THREE.Group>, x: number) => (
    <group ref={r} position={[x, 1.42, 0]}>
      <mesh material={M.suit} position={[0, -0.32, 0]} castShadow>
        <boxGeometry args={[0.12, 0.62, 0.14]} />
      </mesh>
      <mesh material={M.skin} position={[0, -0.68, 0]}>
        <boxGeometry args={[0.1, 0.12, 0.11]} />
      </mesh>
    </group>
  );
  return (
    <group ref={refs.root}>
      {leg(refs.legL, -0.1)}
      {leg(refs.legR, 0.1)}
      <mesh material={M.suit} position={[0, 1.18, 0]} castShadow>
        <boxGeometry args={[0.42, 0.56, 0.24]} />
      </mesh>
      <mesh material={vest} position={[0, 1.2, 0]}>
        <boxGeometry args={[0.44, 0.46, 0.26]} />
      </mesh>
      {arm(refs.armL, -0.28)}
      {arm(refs.armR, 0.28)}
      <mesh material={M.skin} position={[0, 1.6, 0]}>
        <boxGeometry args={[0.2, 0.24, 0.22]} />
      </mesh>
      <mesh material={helmet} position={[0, 1.74, 0]} castShadow>
        <sphereGeometry args={[0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  );
}

const usePerson = () => ({ root: useRef<THREE.Group>(null), armL: useRef<THREE.Group>(null), armR: useRef<THREE.Group>(null), legL: useRef<THREE.Group>(null), legR: useRef<THREE.Group>(null), pos: useMemo(() => new THREE.Vector3(), []), phase: { v: 0 } });

/** Walk a person towards a spot (m/s), facing where they go, then facing `look`. */
function walk(p: ReturnType<typeof usePerson>, want: THREE.Vector3, look: THREE.Vector3, dt: number, speed = 2.2) {
  const g = p.root.current;
  if (!g) return;
  const d = want.clone().sub(p.pos).setY(0);
  const L = d.length();
  const step = Math.min(L, speed * dt);
  if (L > 0.05) p.pos.addScaledVector(d.normalize(), step);
  const moving = L > 0.3;
  g.position.copy(p.pos);
  const face = moving ? want : look;
  g.rotation.y = Math.atan2(face.x - p.pos.x, face.z - p.pos.z);
  p.phase.v += moving ? dt * 7 : 0;
  const s = moving ? Math.sin(p.phase.v) * 0.6 : 0;
  p.legL.current!.rotation.x = s;
  p.legR.current!.rotation.x = -s;
  return moving;
}

export function Workers() {
  const mode = useUI((s) => s.mode);
  const sm = usePerson();
  const r1 = usePerson();
  const r2 = usePerson();
  const label = useRef<THREE.Group>(null);
  const text = useRef<{ text: string } & THREE.Object3D>(null);
  const ropes = useRef<(THREE.Mesh | null)[]>([]);
  const group = useRef<THREE.Group>(null);
  const init = useRef(false);
  const tmp = useMemo(() => ({ want: new THREE.Vector3(), look: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() }), []);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.05);
    const on = mode === 'crane';
    group.current!.visible = on;
    if (!on) return;
    if (stepSignals(cr, dt)) toast(`Signalman: aba-aba "${SIGN_TEXT[sig.cur]}" tidak diikuti! (${sig.ignored}×)`, 3500);
    const L = cr.loads[cr.attached >= 0 ? cr.attached : cr.target];
    if (!L) return;
    const tip = tipWorld(cr);
    // signalman: beside the hook's ground point, 9 m to the operator's right, facing the crane cab
    const dx = tip.x - cr.x;
    const dz = tip.z - cr.z;
    const n = Math.hypot(dx, dz) || 1;
    const rx = -dz / n;
    const rz = dx / n;
    const off = Math.max(L.def.size[0], L.def.size[2]) / 2 + 7;
    tmp.want.set(cr.hook.x + rx * off - (dx / n) * 4, 0, cr.hook.z + rz * off - (dz / n) * 4);
    if (!init.current) {
      sm.pos.copy(tmp.want);
      r1.pos.set(L.x + 3, 0, L.z);
      r2.pos.set(L.x - 3, 0, L.z);
      init.current = true;
    }
    tmp.look.set(cr.x, 0, cr.z);
    const smMoving = walk(sm, tmp.want, tmp.look, dt, 3);
    const pose = signPose(smMoving ? 'none' : sig.cur, clock.elapsedTime);
    sm.armL.current!.rotation.set(pose.armL[0], 0, pose.armL[1]);
    sm.armR.current!.rotation.set(pose.armR[0], 0, pose.armR[1]);
    label.current!.position.set(sm.pos.x, 2.6, sm.pos.z);
    label.current!.visible = sig.cur !== 'none' && !smMoving;
    if (text.current && text.current.text !== SIGN_TEXT[sig.cur]) text.current.text = SIGN_TEXT[sig.cur];
    // riggers: at the load's two ends along its long axis, 3 m off, tag lines to the ends while it flies
    const long = L.def.size[0] >= L.def.size[2];
    const half = (long ? L.def.size[0] : L.def.size[2]) / 2;
    const ax = long ? Math.cos(L.yaw) : Math.sin(L.yaw);
    const az = long ? -Math.sin(L.yaw) : Math.cos(L.yaw);
    const flying = cr.attached >= 0 && L.state === 'air';
    const reach = half + (flying ? 4.5 : 1.5);
    [r1, r2].forEach((p, i) => {
      const k = i ? -1 : 1;
      tmp.want.set(L.x + ax * reach * k, 0, L.z + az * reach * k);
      walk(p, tmp.want, tmp.a.set(L.x, 0, L.z), dt, 2.4);
      // holding the line up, arm forward
      p.armR.current!.rotation.set(flying ? -1.0 : 0, 0, 0);
      const rope = ropes.current[i];
      if (!rope) return;
      rope.visible = flying;
      if (flying) {
        tmp.a.set(p.pos.x, 1.0, p.pos.z).addScaledVector(tmp.b.set(L.x - p.pos.x, 0, L.z - p.pos.z).normalize(), 0.45);
        tmp.b.set(L.x + ax * half * k, L.y + L.def.size[1] * 0.3, L.z + az * half * k);
        const len = tmp.a.distanceTo(tmp.b);
        rope.position.copy(tmp.a).add(tmp.b).multiplyScalar(0.5);
        rope.scale.set(1, len, 1);
        rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmp.b.clone().sub(tmp.a).normalize());
      }
    });
  });
  return (
    <group ref={group}>
      <Person vest={M.vest} helmet={M.helmetW} refs={sm} />
      <Person vest={M.vest2} helmet={M.helmetY} refs={r1} />
      <Person vest={M.vest2} helmet={M.helmetY} refs={r2} />
      {[0, 1].map((i) => (
        <mesh key={i} ref={(o) => (ropes.current[i] = o)} material={M.rope}>
          <cylinderGeometry args={[0.012, 0.012, 1, 5]} />
        </mesh>
      ))}
      <group ref={label}>
        <Billboard>
          <Text ref={text as never} fontSize={0.55} color="#ffffff" outlineWidth={0.05} outlineColor="#c2410c" anchorY="bottom">
            {' '}
          </Text>
        </Billboard>
      </group>
    </group>
  );
}
