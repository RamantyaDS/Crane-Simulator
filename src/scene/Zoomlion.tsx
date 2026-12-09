// Zoomlion ZAT40000H763 model (carrier frame: x left, z forward, y up; origin at the carrier centre on the ground).
// 22.5 m 10-axle carrier with the driver's cab at the front, four long outrigger beams for the 16 × 16 m base, the
// upper with its cab, twin winches and a counterweight stack that grows with the selected counterweight, the 7-section
// telescopic boom with its luffing cylinder, the Y-type superlift masts guying the boom, and the lattice wind boom.
// Shapes are from the product photos; dimensions are estimated where not published. Static parts are baked.
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { deflection, jibElevation, pads } from '../sim/crane';
import { SPEC } from '../sim/spec';
import { cr } from '../store';
import { Bake } from './Bake';
import { craneObj, HookBlock, Lattice, RB, Ropes, sectionGeo } from './Crane';
import { Box, Cyl, M, useCanvasTexture } from './parts';
import { Wheel, type TyreSpec } from './tyre';
import { CarrierCab, OperatorCab } from './zlCabs';

const DECK = SPEC.deckY;
const ZL_TYRE: TyreSpec = { R: SPEC.tyreR, W: SPEC.tyreW, rimR: 0.4, tread: 'lug', lugs: 22, label: '16.00R25  CRANE' };

// ---------- carrier ----------
// Livery and layout from the user's ZAT40000H site photos: gunmetal carrier with a full-width driver's cab, light
// engine module behind it, black lattice outrigger beams with yellow/black end plates, dark ballast with hazard strips.

/** Diagonal warning stripes as one shared material (yellow/black on this crane). */
function useStripeMat(a = '#f2c21c', b = '#151515') {
  const tex = useCanvasTexture(128, 32, (g) => {
    g.fillStyle = a;
    g.fillRect(0, 0, 128, 32);
    g.fillStyle = b;
    for (let x = -32; x < 160; x += 32) {
      g.beginPath();
      g.moveTo(x, 32);
      g.lineTo(x + 16, 32);
      g.lineTo(x + 32, 0);
      g.lineTo(x + 16, 0);
      g.fill();
    }
  });
  return useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }), [tex]);
}

function Plate({ w, h, m, ...p }: { w: number; h: number; m: THREE.Material } & JSX.IntrinsicElements['group']) {
  return (
    <group {...p}>
      <mesh material={m}>
        <planeGeometry args={[w, h]} />
      </mesh>
    </group>
  );
}

/** Ladder: two rails and rungs, standing on the ground of its group, facing ±x. */
function Ladder({ h, w = 0.45, m = M.steel, ...p }: { h: number; w?: number; m?: THREE.Material } & JSX.IntrinsicElements['group']) {
  const n = Math.max(2, Math.round(h / 0.3));
  return (
    <group {...p}>
      {[-1, 1].map((k) => (
        <Cyl key={k} r={0.025} l={h} m={m} position={[0, h / 2, (k * w) / 2]} seg={8} />
      ))}
      {Array.from({ length: n }, (_, i) => (
        <Cyl key={i} r={0.018} l={w} axis="z" m={m} position={[0, ((i + 0.6) * h) / n, 0]} seg={6} />
      ))}
    </group>
  );
}

const PIPE = new THREE.MeshStandardMaterial({ color: '#d7dadc', metalness: 1, roughness: 0.2, side: THREE.DoubleSide });
const SOOT = new THREE.MeshBasicMaterial({ color: '#0b0b0b', side: THREE.DoubleSide });
/** Exhaust stack: an open chrome tube (you see into it), sooty inside, a lip at the top, a heat shield and clamps. */
function Stack({ r, h, ...p }: { r: number; h: number } & JSX.IntrinsicElements['group']) {
  return (
    <group {...p}>
      <mesh position={[0, h / 2, 0]} material={PIPE} castShadow>
        <cylinderGeometry args={[r, r, h, 20, 1, true]} />
      </mesh>
      <mesh position={[0, h / 2, 0]} material={SOOT}>
        <cylinderGeometry args={[r * 0.9, r * 0.9, h - 0.02, 20, 1, true]} />
      </mesh>
      <mesh position={[0, h - 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]} material={SOOT}>
        <circleGeometry args={[r * 0.9, 20]} />
      </mesh>
      <mesh position={[0, h, 0]} rotation={[Math.PI / 2, 0, 0]} material={PIPE}>
        <torusGeometry args={[r, 0.012, 6, 20]} />
      </mesh>
      {/* perforated heat shield on the lower half, two clamps */}
      <mesh position={[0, h * 0.35, 0]} material={M.black}>
        <cylinderGeometry args={[r + 0.03, r + 0.03, h * 0.45, 20, 1, true]} />
      </mesh>
      {[0.15, 0.6].map((k) => (
        <mesh key={k} position={[0, h * k, 0]} rotation={[Math.PI / 2, 0, 0]} material={M.steel}>
          <torusGeometry args={[r + 0.035, 0.015, 6, 20]} />
        </mesh>
      ))}
    </group>
  );
}

/** The exhaust outlet (upper frame, on the power pack at the back), for the smoke in Fx. */
export const ZL_EXHAUST = [-2.3, SPEC.deckY + 3.5, -5.6] as const;

/** Handrail along z: posts and two rails. */
function Rail({ z0, z1, h = 1.0, ...p }: { z0: number; z1: number; h?: number } & JSX.IntrinsicElements['group']) {
  const n = Math.max(2, Math.round((z1 - z0) / 1.5) + 1);
  return (
    <group {...p}>
      {Array.from({ length: n }, (_, i) => (
        <Cyl key={i} r={0.03} l={h} m={M.hookYellow} position={[0, h / 2, z0 + ((z1 - z0) * i) / (n - 1)]} seg={8} />
      ))}
      {[h, h * 0.5].map((y) => (
        <Cyl key={y} r={0.03} l={z1 - z0} axis="z" m={M.hookYellow} position={[0, y, (z0 + z1) / 2]} seg={8} />
      ))}
    </group>
  );
}

const CAB_Z = SPEC.carrierLen / 2 - 1.3; // full-width driver's cab
/** Guide sheaves for the hoist ropes, upper frame: above and behind the boom foot, clear of it at any boom angle. */
const GUIDE = { y: SPEC.deckY + 4.9, z: -4.3 };
const ENGINE_Z = CAB_Z - 2.6; // engine module behind it

function Carrier() {
  const L = SPEC.carrierLen;
  const F = L / 2;
  const stripes = useStripeMat();
  return (
    <group>
      {/* frame, body sides, deck */}
      <RB s={[1.3, 0.8, L - 1.5]} r={0.05} m={M.zlGunDark} position={[0, 1.15, 0]} />
      <RB s={[2.96, 0.62, L - 3.2]} r={0.08} m={M.zlGun} position={[0, DECK - 0.31, -1.4]} />
      {[1, -1].map((s) => (
        <group key={s}>
          <Box s={[0.03, 0.22, L - 4]} m={M.zlGunDark} position={[s * 1.49, DECK - 0.55, -1.4]} />
          <Text position={[s * 1.5, DECK - 0.22, -3]} rotation={[0, (s * Math.PI) / 2, 0]} fontSize={0.32} color="#e8eaec" fontWeight={700}>
            ZOOMLION
          </Text>
        </group>
      ))}
      {/* mudguards with their outer lips over each axle */}
      {SPEC.axles.map((z) =>
        [1, -1].map((s) => (
          <group key={`${z}${s}`} position={[s * (SPEC.track / 2), SPEC.tyreR * 2 + 0.08, z]}>
            <Box s={[0.62, 0.06, 1.8]} m={M.lbBlack} />
            <Box s={[0.04, 0.28, 1.8]} m={M.lbBlack} position={[s * 0.31, -0.12, 0]} />
          </group>
        )),
      )}
      {/* full-width driver's cab, lofted to the photos' shape */}
      <group position={[0, 0, CAB_Z]}>
        <CarrierCab />
      </group>
      {/* bumper with the warning plate and tow eyes */}
      <Box s={[2.98, 0.45, 0.35]} m={M.zlGunDark} position={[0, 0.95, F - 0.05]} />
      <Plate w={1.4} h={0.28} m={stripes} position={[0, 0.95, F + 0.13]} />
      {/* engine module behind the cab: light grey, louvres both sides */}
      <group position={[0, DECK, ENGINE_Z]}>
        <RB s={[2.9, 0.88, 2.4]} r={0.1} m={M.zlSilver} position={[0, 0.44, 0]} />
        {[1, -1].map((s) =>
          Array.from({ length: 4 }, (_, i) => <Box key={`${s}${i}`} s={[0.03, 0.05, 1.6]} m={M.black} position={[s * 1.46, 0.25 + i * 0.15, 0]} />),
        )}
      </group>
      {/* deck plating and air tanks between the upper and the engine module, boom rest */}
      <Box s={[2.9, 0.04, 3.4]} m={M.checker} position={[0, DECK + 0.02, 4.4]} />
      {[1.15, -1.15].map((x) => (
        <Cyl key={x} r={0.2} l={1.8} axis="z" m={M.greyLight} position={[x, DECK + 0.24, 3.9]} seg={16} />
      ))}
      <group position={[0, DECK, 5.7]}>
        {[-0.9, 0.9].map((x) => (
          <Box key={x} s={[0.2, 0.9, 0.2]} m={M.zlGunDark} position={[x, 0.45, 0]} />
        ))}
        <Box s={[2.0, 0.16, 0.4]} m={M.zlGunDark} position={[0, 0.9, 0]} />
        <Box s={[1.4, 0.06, 0.42]} m={M.rubber} position={[0, 1.0, 0]} />
      </group>
      {/* side tool boxes and fuel/hydraulic tanks under the deck between the outrigger boxes and the axles */}
      {[1, -1].map((s) => (
        <group key={s}>
          <RB s={[0.5, 0.5, 1.0]} r={0.04} m={M.zlGunDark} position={[s * 1.25, DECK - 0.95, 0]} />
          <Box s={[0.02, 0.04, 0.3]} m={M.chrome} position={[s * 1.51, DECK - 0.85, 0]} />
        </group>
      ))}
      {/* rear power pack, lamps, ladder, warning plate, grille */}
      <RB s={[2.8, 1.1, 2.2]} r={0.1} m={M.zlGun} position={[0, DECK + 0.45, -F + 1.3]} />
      <Box s={[2.98, 0.45, 0.35]} m={M.zlGunDark} position={[0, 0.95, -F + 0.05]} />
      {[1.1, -1.1].map((x) => (
        <group key={x}>
          <Box s={[0.32, 0.15, 0.04]} m={M.redLamp} position={[x, 1.25, -F - 0.14]} />
          <Box s={[0.16, 0.15, 0.04]} m={M.amberLight} position={[x * 0.62, 1.25, -F - 0.14]} />
        </group>
      ))}
      <Plate w={1.4} h={0.28} m={stripes} position={[0, 0.95, -F - 0.13]} rotation={[0, Math.PI, 0]} />
      <Ladder h={2.3} w={0.45} position={[0, 1.15, -F - 0.2]} rotation={[0, Math.PI / 2, 0]} />
      {Array.from({ length: 5 }, (_, i) => (
        <Box key={i} s={[2.2, 0.05, 0.04]} m={M.black} position={[0, DECK + 0.2 + i * 0.15, -F + 0.18]} />
      ))}
      <RearDetail />
    </group>
  );
}

/** Signal lamps that light up: indicators (left = +x), brake, tail, reversing. Driven by SignalLamps below. */
export const LAMPS = {
  indL: new THREE.MeshStandardMaterial({ color: '#7a4200', emissive: '#ff9a00', emissiveIntensity: 0, roughness: 0.25 }),
  indR: new THREE.MeshStandardMaterial({ color: '#7a4200', emissive: '#ff9a00', emissiveIntensity: 0, roughness: 0.25 }),
  brake: new THREE.MeshStandardMaterial({ color: '#5a0000', emissive: '#ff1a0a', emissiveIntensity: 0, roughness: 0.25 }),
  tail: new THREE.MeshStandardMaterial({ color: '#5a0000', emissive: '#ff1a0a', emissiveIntensity: 0, roughness: 0.25 }),
  reverse: new THREE.MeshStandardMaterial({ color: '#c8c8c0', emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.2 }),
};

/** Indicators flash with the steering (or all four after an accident), brakes light when braking, tails with the
 *  engine, reversing lamps in reverse. */
function SignalLamps() {
  useFrame(({ clock }) => {
    const on = cr.engine === 'running';
    const blink = clock.elapsedTime % 0.7 < 0.38;
    const hazard = !!cr.failed;
    const left = on && (hazard || (cr.steerInput > 0.25 && !SPEC.crawler));
    const right = on && (hazard || cr.steerInput < -0.25);
    LAMPS.indL.emissiveIntensity = left && blink ? 3.2 : 0;
    LAMPS.indR.emissiveIntensity = right && blink ? 3.2 : 0;
    LAMPS.indL.color.set(left && blink ? '#ffb000' : '#7a4200');
    LAMPS.indR.color.set(right && blink ? '#ffb000' : '#7a4200');
    const braking = on && (cr.brake > 0.05 || (Math.abs(cr.v) > 0.3 && cr.pedal < 0.05));
    LAMPS.brake.emissiveIntensity = braking ? 3.5 : on ? 0.6 : 0;
    LAMPS.brake.color.set(braking ? '#ff2a1a' : '#5a0000');
    LAMPS.tail.emissiveIntensity = on ? 0.9 : 0;
    LAMPS.reverse.emissiveIntensity = on && cr.dir === 'R' ? 2.5 : 0;
  });
  return null;
}

const REFLECT_RED = new THREE.MeshStandardMaterial({ color: '#c41a12', emissive: '#5a0000', emissiveIntensity: 0.25, roughness: 0.3 });
const REFLECT_WHITE = new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.3 });

/** Rear of the carrier: stacked lamp clusters, red/white marking plates, number plate, mud flaps behind the last axle,
 *  name on the power pack, its side louvres, reversing camera and work lamps, the under-run bar, tow pin. */
function RearDetail() {
  const F = SPEC.carrierLen / 2;
  const back = -F - 0.16;
  const last = SPEC.axles[SPEC.axles.length - 1];
  return (
    <group>
      {[1, -1].map((s) => (
        <group key={s} position={[s * 1.28, 0, back]}>
          {/* lamp cluster: indicator, brake, reversing, tail; a second indicator up on the power pack corner */}
          <Box s={[0.42, 0.8, 0.06]} m={M.black} position={[0, 1.42, 0]} />
          <Box s={[0.34, 0.17, 0.03]} m={s > 0 ? LAMPS.indL : LAMPS.indR} position={[0, 1.71, -0.035]} />
          <Box s={[0.34, 0.2, 0.03]} m={LAMPS.brake} position={[0, 1.5, -0.035]} />
          <Box s={[0.34, 0.12, 0.03]} m={LAMPS.reverse} position={[0, 1.32, -0.035]} />
          <Box s={[0.34, 0.12, 0.03]} m={LAMPS.tail} position={[0, 1.16, -0.035]} />
          <Box s={[0.3, 0.14, 0.04]} m={s > 0 ? LAMPS.indL : LAMPS.indR} position={[s * 0.16, SPEC.deckY + 0.95, 1.12]} />
          {/* red/white marking plate below */}
          {Array.from({ length: 4 }, (_, k) => (
            <Box key={k} s={[0.11, 0.3, 0.02]} m={k % 2 ? REFLECT_WHITE : REFLECT_RED} position={[-0.17 + k * 0.115, 0.6, 0.0]} rotation={[0, 0, s * 0.6]} />
          ))}
          {/* mud flap behind the last axle */}
          <group position={[-s * 0.05, 0, F + last - SPEC.tyreR - 0.25 + 0.16]}>
            <Box s={[0.6, 0.8, 0.03]} m={M.rubber} position={[0, 0.65, 0]} />
            <Box s={[0.5, 0.08, 0.035]} m={REFLECT_WHITE} position={[0, 0.85, 0]} />
          </group>
        </group>
      ))}
      {/* number plate with its lamp, rear reflector strip */}
      <Box s={[0.62, 0.22, 0.02]} m={REFLECT_WHITE} position={[0.0, 0.62, back - 0.02]} />
      <Text position={[0, 0.62, back - 0.04]} rotation={[0, Math.PI, 0]} fontSize={0.11} color="#111" fontWeight={700}>
        B 4000 ZL
      </Text>
      <Box s={[0.18, 0.05, 0.06]} m={M.lens} position={[0, 0.77, back - 0.02]} />
      <Box s={[2.6, 0.05, 0.02]} m={REFLECT_RED} position={[0, 1.08, back - 0.02]} />
      {/* under-run protection bar and tow pin */}
      <Box s={[2.5, 0.12, 0.12]} m={M.zlGunDark} position={[0, 0.45, back - 0.12]} />
      {[-0.9, 0.9].map((x) => (
        <Box key={x} s={[0.1, 0.45, 0.1]} m={M.zlGunDark} position={[x, 0.62, back - 0.06]} />
      ))}
      <Cyl r={0.07} l={0.3} m={M.steel} position={[0, 0.82, back - 0.1]} seg={10} />
      {/* power pack: name across the back, side louvres, reversing camera, work lamps, beacon */}
      <Text position={[0, SPEC.deckY + 0.78, -F + 0.18 - 0.02]} rotation={[0, Math.PI, 0]} fontSize={0.2} color="#e8eaec" fontWeight={700}>
        ZOOMLION
      </Text>
      {[1, -1].map((s) =>
        Array.from({ length: 5 }, (_, i) => <Box key={`${s}${i}`} s={[0.03, 0.05, 1.5]} m={M.black} position={[s * 1.415, SPEC.deckY + 0.15 + i * 0.15, -F + 1.3]} />),
      )}
      <Box s={[0.14, 0.1, 0.12]} m={M.black} position={[0, SPEC.deckY + 1.06, -F + 0.25]} />
      <Cyl r={0.035} l={0.02} axis="z" m={M.glassDark} position={[0, SPEC.deckY + 1.06, -F + 0.185]} seg={10} />
      {[-1.1, 1.1].map((x) => (
        <Box key={x} s={[0.22, 0.12, 0.08]} m={M.lens} position={[x, SPEC.deckY + 1.05, -F + 0.22]} />
      ))}
      <Cyl r={0.08} l={0.14} m={M.amberLight} position={[0.7, SPEC.deckY + 1.08, -F + 0.6]} />
      {/* side marker lamps along the carrier */}
      {[1, -1].map((s) => SPEC.axles.filter((_, i) => i % 2 === 1).map((z) => <Box key={`${s}${z}`} s={[0.03, 0.08, 0.16]} m={s > 0 ? LAMPS.indL : LAMPS.indR} position={[s * 1.5, SPEC.deckY - 0.45, z]} />))}
    </group>
  );
}

/** Swing-out (X) outriggers: four telescopic box legs hinged on brackets at the chassis sides, swung out diagonally to
 *  the pads of the 16 × 16 m base (seen from above they form an X). Folded along the chassis for travel. The sim's pad
 *  positions drive them: each leg points from its hinge to its pad and telescopes to reach it. */
export const HINGE = { x: 1.85, z: 2.0, y: 1.95 };
const LEG_OUT = 5.6; // fixed outer box length

function Outriggers() {
  const legs = useRef<THREE.Group[]>([]);
  const inner = useRef<THREE.Group[]>([]);
  const ends = useRef<THREE.Group[]>([]);
  const jacks = useRef<THREE.Group[]>([]);
  const padsG = useRef<THREE.Group[]>([]);
  const mats = useRef<THREE.Group[]>([]);
  const stripes = useStripeMat();
  useFrame(() => {
    pads(cr).forEach(([x, z], i) => {
      const hx = Math.sign(x) * HINGE.x;
      const hz = Math.sign(z) * HINGE.z;
      const dx = x - hx;
      const dz = z - hz;
      const len = Math.hypot(dx, dz);
      const leg = legs.current[i];
      if (leg) leg.rotation.y = Math.atan2(dx, dz);
      if (inner.current[i]) inner.current[i].position.z = len - 3.4;
      if (ends.current[i]) ends.current[i].position.z = len;
      if (jacks.current[i]) jacks.current[i].position.y = -cr.jacks[i] - 0.1;
      const travel = cr.beam < SPEC.outrigger.retracted.x + 0.3 && cr.jacks.every((j) => j < 0.02);
      if (padsG.current[i]) padsG.current[i].visible = !travel;
      const m = mats.current[i];
      if (m) {
        m.visible = cr.mats && !cr.onTyres;
        m.position.y = -(cr.lift + HINGE.y) + 0.1 - cr.sink[i];
      }
    });
  });
  const P: [number, number][] = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  const H = 0.7;
  const W = 0.62;
  const bays = 4;
  return (
    <group>
      {P.map(([sx, sz], i) => (
        <group key={i} position={[sx * HINGE.x, HINGE.y, sz * HINGE.z]}>
          {/* hinge bracket on the chassis side */}
          <Bake>
            <RB s={[0.5, 1.0, 0.9]} r={0.04} m={M.zlGunDark} position={[-sx * 0.15, 0, 0]} />
            <Cyl r={0.16} l={1.2} m={M.steel} />
          </Bake>
          <group ref={(el) => el && (legs.current[i] = el)}>
            {/* outer box with lattice-braced sides */}
            <Bake>
              <RB s={[W, H, LEG_OUT]} r={0.04} m={M.zlGunDark} position={[0, 0, LEG_OUT / 2]} />
              {[1, -1].map((k) => (
                <group key={k} position={[(k * W) / 2 + k * 0.03, 0, 0]}>
                  {[H / 2 - 0.06, -H / 2 + 0.06].map((y) => (
                    <Box key={y} s={[0.05, 0.1, LEG_OUT]} m={M.black} position={[0, y, LEG_OUT / 2]} />
                  ))}
                  {Array.from({ length: bays + 1 }, (_, b) => (
                    <Box key={`p${b}`} s={[0.05, H, 0.08]} m={M.black} position={[0, 0, (b * LEG_OUT) / bays]} />
                  ))}
                  {Array.from({ length: bays }, (_, b) => (
                    <Box key={`d${b}`} s={[0.05, Math.hypot(LEG_OUT / bays, H) - 0.1, 0.06]} m={M.black} position={[0, 0, ((b + 0.5) * LEG_OUT) / bays]} rotation={[(b % 2 ? 1 : -1) * Math.atan2(LEG_OUT / bays, H), 0, 0]} />
                  ))}
                </group>
              ))}
            </Bake>
            {/* inner telescopic box sliding out of it */}
            <group ref={(el) => el && (inner.current[i] = el)}>
              <RB s={[W - 0.12, H - 0.12, 3.4]} r={0.03} m={M.zlGun} position={[0, 0, 1.7]} />
            </group>
            {/* jack housing, warning plates, jack and pad at the leg end */}
            <group ref={(el) => el && (ends.current[i] = el)}>
              <Bake>
                <RB s={[0.95, 1.4, 0.95]} r={0.05} m={M.zlGunDark} position={[0, 0.1, 0]} />
                <Plate w={0.85} h={1.2} m={stripes} position={[0, 0.1, 0.485]} />
                {[1, -1].map((k) => (
                  <Plate key={k} w={0.85} h={0.5} m={stripes} position={[k * 0.485, 0.5, 0]} rotation={[0, (k * Math.PI) / 2, 0]} />
                ))}
              </Bake>
              <group ref={(el) => el && (padsG.current[i] = el)}>
                <group ref={(el) => el && (jacks.current[i] = el)}>
                  <Cyl r={0.28} l={1.8} m={M.chrome} position={[0, -0.4, 0]} />
                  <Cyl r={SPEC.outrigger.pad / 2} l={0.18} m={M.lbBlack} position={[0, -1.3, 0]} seg={28} />
                </group>
              </group>
              <group ref={(el) => el && (mats.current[i] = el)}>
                <Box s={[3.6, 0.2, 3.6]} m={M.matWood} />
              </group>
            </group>
          </group>
        </group>
      ))}
    </group>
  );
}

function Wheels() {
  const roll = useRef(0);
  const spin = useRef<THREE.Group[]>([]);
  const steer = useRef<THREE.Group[]>([]);
  const zf = SPEC.axles[0];
  const zl = SPEC.axles[SPEC.axles.length - 1];
  useFrame((_, dt) => {
    roll.current += (cr.v / SPEC.tyreR) * Math.min(dt, 0.05);
    for (const g of spin.current) g.rotation.x = roll.current;
    const d = cr.steer;
    for (const g of steer.current) {
      const z = g.userData.z as number;
      // every axle steers on an all-terrain crane, by its distance from the turning centre
      g.rotation.y =
        cr.steerMode === 'front' ? (d * (z - zl * 0.66)) / (zf - zl * 0.66) : cr.steerMode === 'rear' ? (-d * (zf * 0.66 - z)) / (zf * 0.66 - zl) : cr.steerMode === 'all' ? (d * z) / zf : d;
    }
  });
  const keep = (list: THREE.Group[]) => (el: THREE.Group | null) => {
    if (el && !list.includes(el)) list.push(el);
  };
  return (
    <group>
      {SPEC.axles.map((z, ai) =>
        [-1, 1].map((s) => (
          <group key={`${ai}${s}`} position={[(s * SPEC.track) / 2, SPEC.tyreR, z]} ref={keep(steer.current)} userData={{ z }}>
            <group ref={keep(spin.current)}>
              <Wheel spec={ZL_TYRE} side={s as 1 | -1} rim={M.greyLight} />
            </group>
          </group>
        )),
      )}
    </group>
  );
}

// ---------- upper ----------

function Upper() {
  const P = SPEC.pin;
  return (
    <group>
      <Cyl r={2.0} l={0.3} m={M.lbBlack} position={[0, DECK + 0.15, 0]} seg={48} />
      <RB s={[3.4, 1.3, 11.5]} r={0.08} m={M.zlSilver} position={[0, DECK + 0.95, -3.2]} />
      <Text position={[1.71, DECK + 1.0, -6.5]} rotation={[0, Math.PI / 2, 0]} fontSize={0.4} color="#1d6fb8" fontWeight={700}>
        ZOOMLION
      </Text>
      {/* boom foot brackets and pin */}
      {[-1, 1].map((s) => (
        <RB key={s} s={[0.3, 2.4, 2.6]} r={0.05} m={M.zlGreen} position={[s * 1.35, P.y - 0.9, P.z]} />
      ))}
      <Cyl r={0.3} l={3.1} axis="x" m={M.steel} position={[0, P.y, P.z]} />
      {/* luffing cylinder trunnion brackets at the front of the upper */}
      {[-1.4, -0.3, 0.3, 1.4].map((x) => (
        <RB key={x} s={[0.22, 1.1, 1.2]} r={0.04} m={M.zlGunDark} position={[x, DECK + 1.25, 2.6]} />
      ))}
      {/* rope guide: an A-frame behind the boom foot carries the sheaves that lead both hoist ropes up over the boom foot */}
      {[-0.75, 0.75].map((x) => (
        <RB key={x} s={[0.18, GUIDE.y - DECK - 1.6, 0.25]} r={0.03} m={M.zlGreenDark} position={[x, (GUIDE.y + DECK + 1.6) / 2, GUIDE.z]} rotation={[0, 0, x > 0 ? -0.12 : 0.12]} />
      ))}
      <Cyl r={0.06} l={1.4} axis="x" m={M.steel} position={[0, GUIDE.y, GUIDE.z]} />
      {[-0.14, 0.14].map((x) => (
        <Cyl key={x} r={0.32} l={0.1} axis="x" m={M.steel} position={[x, GUIDE.y, GUIDE.z]} seg={20} />
      ))}
      {/* twin main winches behind the boom foot */}
      {[-5.9, -7.5].map((z) => (
        <group key={z} position={[0, DECK + 2.0, z]}>
          <Cyl r={0.75} l={2.3} axis="x" m={M.rope} />
          {[-1.2, 1.2].map((x) => (
            <Cyl key={x} r={0.95} l={0.1} axis="x" m={M.zlGreen} position={[x, 0, 0]} />
          ))}
        </group>
      ))}
      {/* power pack on the right, the operator's cab on the left front */}
      <RB s={[1.5, 1.8, 4.0]} r={0.1} m={M.lbWhite} position={[-2.3, DECK + 1.5, -4.2]} />
      <Box s={[1.52, 0.12, 4.02]} m={M.zlGun} position={[-2.3, DECK + 1.1, -4.2]} />
      <group position={[2.15, DECK + 0.6, 1.0]}>
        <OperatorCab />
        <Box s={[1.17, 0.1, 2.52]} m={M.zlGun} position={[0, 0.3, 0]} />
      </group>
      <Box s={[0.9, 0.08, 1.4]} m={M.checker} position={[1.75, DECK + 0.62, 2.9]} />
      <UpperDetail />
    </group>
  );
}

/** Upper details: cab glazing frames, wiper, roof rail and work lights, power-pack louvres and exhausts, walkway
 *  plating with its handrail, the access ladder and the slewing ring gear. */
function UpperDetail() {
  const top = DECK + 1.6;
  return (
    <group>
      <Box s={[0.5, 0.05, 0.6]} m={M.checker} position={[2.95, DECK + 0.35, 0.5]} />
      {/* power pack: louvres, door seams, exhausts, name */}
      {[-3.2, -5.2].map((z) =>
        Array.from({ length: 7 }, (_, i) => <Box key={`${z}${i}`} s={[0.04, 0.05, 1.5]} m={M.black} position={[-3.06, DECK + 1.0 + i * 0.13, z]} />),
      )}
      {[-2.4, -4.2, -6.0].map((z) => (
        <Box key={z} s={[0.01, 1.5, 0.03]} m={M.black} position={[-3.055, DECK + 1.5, z]} />
      ))}
      <Stack r={0.15} h={1.2} position={[-2.3, DECK + 2.3, -5.6]} />
      <Text position={[-3.07, DECK + 2.05, -4.2]} rotation={[0, -Math.PI / 2, 0]} fontSize={0.34} color="#1d6fb8" fontWeight={700}>
        ZOOMLION
      </Text>
      {/* walkway plating and handrail along the right side, ladder from the carrier deck */}
      <Box s={[1.2, 0.04, 4.8]} m={M.checker} position={[1.05, top + 0.02, -3.7]} />
      <Rail z0={-6.0} z1={-1.4} position={[1.62, top, 0]} />
      <Ladder h={1.6} position={[1.76, DECK, -6.4]} />
      {/* slewing ring gear */}
      <Cyl r={2.08} l={0.12} m={M.steel} position={[0, DECK + 0.06, 0]} seg={48} />
    </group>
  );
}

/** Counterweight: two dark ballast stacks either side of the boom foot on a common tray, yellow/black hazard strips
 *  on the corners (as on the site photos); one slab pair per step, shown as the selected counterweight is fitted. */
function Counterweight() {
  const slabs = useRef<THREE.Group[]>([]);
  const n = 6;
  const per = SPEC.counterweights[SPEC.counterweights.length - 1] / n;
  const stripes = useStripeMat();
  const tray = useRef<THREE.Group>(null);
  useFrame(() => {
    const share = cr.cwTarget !== cr.cw ? cr.cw + (cr.cwTarget - cr.cw) * cr.cwT : cr.cw;
    slabs.current.forEach((g, i) => g && (g.visible = share > per * (i + 0.5)));
    // the tray travels separately (off for the road) and is fitted with the counterweight
    tray.current!.visible = cr.cw > 0 || cr.cwTarget > 0;
  });
  return (
    <group ref={tray} position={[0, DECK + 1.6, SPEC.cwArm]}>
      <RB s={[6.4, 0.5, 4.4]} r={0.06} m={M.zlGunDark} position={[0, 0, 0]} />
      {/* tray detail: stacking pins, lifting eyes, hazard edges, the name on the back */}
      <Bake>
        {[-2.9, 2.9].map((x) =>
          [-1.7, 1.7].map((z) => (
            <group key={`${x}${z}`}>
              <Cyl r={0.12} l={0.3} m={M.steel} position={[x * 0.55, 0.4, z]} seg={12} />
              <mesh position={[x, 0.3, z]} rotation={[Math.PI / 2, 0, 0]} material={M.steel}>
                <torusGeometry args={[0.14, 0.04, 8, 16]} />
              </mesh>
            </group>
          )),
        )}
        <Plate w={6.2} h={0.3} m={stripes} position={[0, 0, -2.205]} rotation={[0, Math.PI, 0]} />
        {[-1, 1].map((k) => (
          <Plate key={k} w={4.2} h={0.3} m={stripes} position={[k * 3.205, 0, 0]} rotation={[0, (k * Math.PI) / 2, 0]} />
        ))}
        {[-1.6, 1.6].map((x) => (
          <Box key={x} s={[0.08, 0.06, 4.2]} m={M.black} position={[x, 0.27, 0]} />
        ))}
      </Bake>
      {Array.from({ length: n }, (_, i) => (
        <group key={i} ref={(el) => el && (slabs.current[i] = el)} position={[0, 0.65 + i * 0.78, 0]}>
          <Bake>
            {[-1, 1].map((k) => (
              <group key={k} position={[k * 1.6, 0, 0]}>
                <RB s={[3.0, 0.74, 4.2]} r={0.05} m={M.ballast} />
                {[-1, 1].map((e) => (
                  <Plate key={e} w={0.35} h={0.7} m={stripes} position={[k * 1.32, 0, e * 2.105]} rotation={[0, e > 0 ? 0 : Math.PI, 0]} />
                ))}
                <Plate w={0.35} h={0.7} m={stripes} position={[k * 1.505, 0, 1.9]} rotation={[0, (k * Math.PI) / 2, 0]} />
                <Plate w={0.35} h={0.7} m={stripes} position={[k * 1.505, 0, -1.9]} rotation={[0, (k * Math.PI) / 2, 0]} />
              </group>
            ))}
          </Bake>
        </group>
      ))}
    </group>
  );
}

// ---------- boom ----------

// base + 6 telescopic sections; at full extension the last one ends at the head
const SEC = Array.from({ length: 7 }, (_, i) => ({ w: 2.3 - i * 0.17, h: 2.9 - i * 0.21, len: i === 0 ? 20.5 : 19.2 }));
const EXT = (SPEC.boomMax - SPEC.boomMin) / 6;
// Y superlift masts on the base section: leaning towards the head (alpha from the boom axis) and splayed sideways (beta)
const MAST = { z: 2.2, len: 20, w: 1.7, alpha: 0.95, splay: 0.7, strutZ: 9.5 };

function Section({ i }: { i: number }) {
  const s = SEC[i];
  const geo = useMemo(() => sectionGeo(s.w, s.h, s.len), [s]);
  const collar = useMemo(() => sectionGeo(s.w + 0.12, s.h + 0.12, 0.5), [s]);
  return (
    <group position={[0, -0.08 - i * 0.05, i === 0 ? -0.7 : 0]}>
      <Bake>
      <mesh geometry={geo} material={M.zlGreen} castShadow receiveShadow />
      {i < SEC.length - 1 && <mesh geometry={collar} material={M.zlGreenDark} position={[0, 0, s.len - 0.3]} castShadow />}
      {/* slide pads at the collar, where the next section runs */}
      {i < SEC.length - 1 &&
        [-1, 1].map((k) => <Box key={k} s={[0.3, 0.1, 0.45]} m={M.black} position={[k * s.w * 0.28, s.h / 2 + 0.11, s.len - 0.05]} />)}
      {i === 0 && (
        <group>
          {/* hose and cable tray along the side, rope guide rollers on top near the foot */}
          {[1, -1].map((k) => (
            <Box key={k} s={[0.12, 0.18, s.len * 0.62]} m={M.black} position={[k * (s.w / 2 + 0.07), s.h * 0.36, s.len * 0.45]} />
          ))}
          <group position={[0, s.h / 2, 3.2]}>
            {[-0.55, 0.55].map((x) => (
              <Box key={x} s={[0.1, 0.45, 0.5]} m={M.zlGreenDark} position={[x, 0.2, 0]} />
            ))}
            <Cyl r={0.17} l={1.0} axis="x" m={M.steel} position={[0, 0.3, 0]} seg={14} />
          </group>
        </group>
      )}
      </Bake>
      {i === 0 &&
        [1, -1].map((side) => (
          <group key={side}>
            <Box s={[0.02, 0.5, s.len * 0.75]} m={M.zlGunDark} position={[(side * (s.w + 0.04)) / 2, -s.h * 0.28, s.len * 0.42]} />
            <Text position={[(side * (s.w + 0.05)) / 2, s.h * 0.15, s.len * 0.55]} rotation={[0, (side * Math.PI) / 2, 0]} fontSize={1.0} color="#111111" fontWeight={700}>
              ZAT40000H7
            </Text>
          </group>
        ))}
    </group>
  );
}

/** Boom head: a lime box around the sheave stack with the yellow and black chevrons on its nose (as on the photos). */
function ZlHead() {
  const chevron = useCanvasTexture(128, 128, (g) => {
    g.fillStyle = '#f2c21c';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#151515';
    for (let i = -1; i < 5; i++) {
      g.beginPath();
      g.moveTo(0, i * 32);
      g.lineTo(64, i * 32 + 32);
      g.lineTo(128, i * 32);
      g.lineTo(128, i * 32 + 14);
      g.lineTo(64, i * 32 + 46);
      g.lineTo(0, i * 32 + 14);
      g.fill();
    }
  });
  return (
    <group>
      <RB s={[2.1, 2.4, 2.4]} r={0.12} m={M.zlGreen} position={[0, 0.1, 0.4]} />
      {[-1, 1].map((k) => (
        <Box key={k} s={[0.12, 2.8, 1.4]} m={M.zlGreenDark} position={[k * 1.1, -0.6, 1.4]} />
      ))}
      {/* sheave stack between the side plates */}
      {Array.from({ length: 7 }, (_, i) => (
        <Cyl key={i} r={1.1} l={0.16} axis="x" m={M.steel} position={[-0.75 + i * 0.25, -0.8, 1.7]} seg={28} />
      ))}
      <Cyl r={0.18} l={2.3} axis="x" m={M.chrome} position={[0, -0.8, 1.7]} />
      <mesh position={[0, 0.3, 1.61]}>
        <planeGeometry args={[1.8, 1.6]} />
        <meshStandardMaterial map={chevron} roughness={0.5} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <Cyl r={0.08} l={0.15} m={M.amberLight} position={[0.7, 1.4, 0.2]} />
      {/* top sheave for the lead rope, anemometer and red aviation light, flood light under the head */}
      <Cyl r={0.42} l={0.25} axis="x" m={M.steel} position={[0, 1.35, -0.5]} seg={20} />
      <Cyl r={0.04} l={1.4} m={M.greyLight} position={[-0.75, 2.0, 0.6]} seg={6} />
      <Cyl r={0.1} l={0.16} m={M.redLamp} position={[-0.75, 2.75, 0.6]} seg={10} />
      <Cyl r={0.03} l={1.0} m={M.greyLight} position={[0.6, 1.8, -0.2]} seg={6} />
      {[0, 2.09, 4.19].map((a) => (
        <mesh key={a} position={[0.6 + Math.cos(a) * 0.18, 2.3, -0.2 + Math.sin(a) * 0.18]} material={M.black}>
          <sphereGeometry args={[0.06, 8, 6]} />
        </mesh>
      ))}
      <Box s={[0.4, 0.12, 0.25]} m={M.lens} position={[0, -1.15, 0.0]} />
    </group>
  );
}

const UP = new THREE.Vector3(0, 1, 0);
function placeRope(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.scale.set(1, a.distanceTo(b), 1);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
}

function Boom() {
  const pivot = useRef<THREE.Group>(null);
  const secs = useRef<THREE.Group[]>([]);
  const head = useRef<THREE.Group>(null);
  const wind = useRef<THREE.Group>(null);
  const parts = useRef<THREE.Group[]>([]);
  const luff = useRef<THREE.Group>(null);
  const rods = useRef<THREE.Mesh[]>([]);
  const eyes = useRef<THREE.Group>(null);
  const guys = useRef<THREE.Group[]>([]);
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }), []);
  const masts = useRef<THREE.Group[]>([]);
  const struts = useRef<THREE.Group[]>([]);
  const tips = useMemo(() => [new THREE.Vector3(), new THREE.Vector3()], []);
  const leads = useRef<THREE.Mesh[]>([]);
  const roller = useMemo(() => new THREE.Vector3(), []);
  const drum = useMemo(() => new THREE.Vector3(), []);
  const top = useMemo(() => new THREE.Vector3(), []);
  const base = useMemo(() => new THREE.Vector3(0, SEC[0].h / 2, MAST.z), []);
  const fwd = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const sag = deflection(cr) / Math.max(20, cr.length);
    const ang = cr.angle - sag * 0.6 - cr.boomBend * 0.9;
    pivot.current!.rotation.x = -ang;
    const ext = (cr.length - SPEC.boomMin) / 6;
    secs.current.forEach((g, i) => g && (g.position.z = i === 0 ? 0 : 0.6 + Math.min(EXT, ext) * i));
    const headZ = cr.length + SPEC.headLen - 0.8;
    head.current!.position.z = headZ;
    craneObj.head = head.current;
    // superlift masts: folded forward on top of the boom for travel, raised into the Y once the boom lifts
    const up = THREE.MathUtils.smoothstep(cr.angle, 0.04, 0.2);
    tmp.c.set(0, 1.0, headZ);
    tmp.b.set(0, SEC[0].h / 2 + 0.75, -0.2); // the guy winch drum near the foot
    tips.forEach((t, k) => {
      const s = k ? -1 : 1;
      const sa = Math.sin(MAST.alpha);
      dir.set(s * (0.07 + (sa * Math.sin(MAST.splay) - 0.07) * up), 0.03 + (sa * Math.cos(MAST.splay) - 0.03) * up, 1 + (Math.cos(MAST.alpha) - 1) * up).normalize();
      masts.current[k]?.quaternion.setFromUnitVectors(fwd, dir);
      t.copy(base).addScaledVector(dir, MAST.len);
      // erecting cylinder from the boom top to the mast
      const st = struts.current[k];
      if (st) {
        st.visible = up > 0.05;
        tmp.a.set(s * 0.5, SEC[0].h / 2, MAST.strutZ);
        if (st.visible) placeRope(st, tmp.a, base.clone().addScaledVector(dir, MAST.len * 0.45));
      }
      for (const [g, to] of [
        [guys.current[k * 2], tmp.c],
        [guys.current[k * 2 + 1], tmp.b],
      ] as const) {
        if (!g) continue;
        g.visible = up > 0.6;
        if (g.visible) placeRope(g, t, to);
      }
    });
    // lead ropes: off the two winch drums, over the guide roller on the base section, along the top to the head sheave
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const rz = 3.2 - 0.7;
    const ry = SEC[0].h / 2 - 0.08 + 0.48;
    roller.set(0, ry * ca + rz * sa, -ry * sa + rz * ca);
    [-5.9, -7.5].forEach((z, k) => {
      const x = k ? 0.35 : -0.35;
      drum.set(x, DECK + 2.0 + 0.78 - SPEC.pin.y, z - SPEC.pin.z);
      const r0 = roller.clone().setX(x * 0.4);
      // drum → guide sheave (top of it) → roller on the base section → head
      tmp.c.set(x * 0.4, GUIDE.y + 0.3 - SPEC.pin.y, GUIDE.z - SPEC.pin.z);
      if (leads.current[k]) placeRope(leads.current[k], drum, tmp.c);
      if (leads.current[k + 4]) placeRope(leads.current[k + 4], tmp.c, r0);
      top.set(x * 0.4, ry, rz);
      tmp.a.set(x * 0.4, 1.35 + 0.42, headZ - 0.5);
      if (leads.current[k + 2]) placeRope(leads.current[k + 2], top, tmp.a);
    });
    // wind boom: grows out of the head while it is fitted
    // assembled piece by piece on the ground in line with the boom (assist crane), from the foot pinned to the head
    // outwards; taken apart from the tip back. Its tip rests on the ground until the boom has lifted it
    const fitting = cr.flyTarget > cr.fly;
    const removing = cr.flyTarget < cr.fly;
    const showLen = fitting ? cr.flyTarget : cr.fly;
    const n = [0, 60, 90].filter((t) => showLen > t).length;
    const w = wind.current!;
    w.visible = showLen > 0;
    w.scale.z = 1;
    w.rotation.x = ang - jibElevation(cr, showLen);
    parts.current.forEach((g, i) => g && (g.visible = i < n && (fitting ? cr.flyT >= (i + 1) / (n + 1) : removing ? cr.flyT < (n - i) / (n + 1) : true)));
    // luffing cylinder from the upper to the base section
    tmp.a.set(0, DECK + 1.5 - SPEC.pin.y, 2.6 - SPEC.pin.z);
    tmp.b.set(0, -1.9 * Math.cos(ang) + 14 * Math.sin(ang), 14 * Math.cos(ang) + 1.9 * Math.sin(ang));
    const l = luff.current!;
    l.position.copy(tmp.a);
    const d = tmp.a.distanceTo(tmp.b);
    l.lookAt(l.parent!.localToWorld(tmp.b.clone()));
    for (const r of rods.current) {
      r.scale.y = Math.max(0.1, d - 7.4);
      r.position.z = 7.4 + (d - 7.4) / 2;
    }
    eyes.current!.position.z = d;
  });
  const windLen = [51, 30, 30];
  return (
    <group position={[0, SPEC.pin.y, SPEC.pin.z]}>
      <group ref={luff}>
        {/* two luffing cylinders side by side */}
        {[-0.85, 0.85].map((x, k) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh position={[0, 0, 3.7]} rotation={[Math.PI / 2, 0, 0]} material={M.zlLuff} castShadow>
              <cylinderGeometry args={[0.5, 0.5, 7.4, 24]} />
            </mesh>
            <mesh position={[0, 0, 7.3]} rotation={[Math.PI / 2, 0, 0]} material={M.zlGunDark}>
              <cylinderGeometry args={[0.56, 0.56, 0.3, 24]} />
            </mesh>
            <mesh ref={(el) => el && (rods.current[k] = el)} rotation={[Math.PI / 2, 0, 0]} material={M.rod} castShadow>
              <cylinderGeometry args={[0.34, 0.34, 1, 20]} />
            </mesh>
          </group>
        ))}
        {/* trunnion pin through the barrel ends at the upper */}
        <Cyl r={0.35} l={2.6} axis="x" m={M.steel} />
        {/* rod eyes, on the pin of the lug under the boom */}
        <group ref={eyes}>
          {[-0.85, 0.85].map((x) => (
            <mesh key={x} position={[x, 0, -0.15]} material={M.rod}>
              <boxGeometry args={[0.5, 0.75, 0.6]} />
            </mesh>
          ))}
        </group>
      </group>
      {[0, 1, 4, 5].map((i) => (
        <mesh key={i} ref={(el) => el && (leads.current[i] = el)} material={M.rope}>
          <cylinderGeometry args={[0.022, 0.022, 1, 6]} />
        </mesh>
      ))}
      <group ref={pivot}>
        {[2, 3].map((i) => (
          <mesh key={i} ref={(el) => el && (leads.current[i] = el)} material={M.rope}>
            <cylinderGeometry args={[0.022, 0.022, 1, 6]} />
          </mesh>
        ))}
        {/* luffing cylinder lug under the base section (rod eyes pin here), guy-rope winch on top near the foot */}
        <Bake>
          {[-1.35, -0.35, 0.35, 1.35].map((x) => (
            <RB key={x} s={[0.22, 0.9, 1.8]} r={0.04} m={M.zlGreenDark} position={[x, -1.65, 14]} />
          ))}
          <Cyl r={0.2} l={2.9} axis="x" m={M.steel} position={[0, -1.9, 14]} />
          <RB s={[1.8, 0.7, 1.6]} r={0.06} m={M.zlGunDark} position={[0, SEC[0].h / 2 + 0.3, -0.2]} />
          <Cyl r={0.45} l={1.5} axis="x" m={M.rope} position={[0, SEC[0].h / 2 + 0.75, -0.2]} />
        </Bake>
        {SEC.map((_, i) => (
          <group key={i} ref={(el) => el && (secs.current[i] = el)}>
            <Section i={i} />
          </group>
        ))}
        {/* Y superlift: two lattice masts splayed sideways, their guy ropes */}
        {tips.map((_, k) => (
          <group key={k} position={[0, SEC[0].h / 2, MAST.z]} ref={(el) => el && (masts.current[k] = el)}>
            <Lattice len={MAST.len} w={MAST.w} m={M.zlGreen} />
            {/* foot bracket and the head with its guy sheaves */}
            <RB s={[MAST.w + 0.3, 0.9, 1.4]} r={0.06} m={M.zlGreenDark} position={[0, 0, 0.5]} />
            <RB s={[MAST.w + 0.2, 1.0, 1.6]} r={0.06} m={M.zlGreen} position={[0, 0.1, MAST.len - 0.6]} />
            {[-0.45, 0.45].map((x) => (
              <Cyl key={x} r={0.55} l={0.18} axis="x" m={M.steel} position={[x, 0.3, MAST.len]} seg={20} />
            ))}
          </group>
        ))}
        {tips.map((_, k) => (
          <group key={`s${k}`} ref={(el) => el && (struts.current[k] = el)}>
            <mesh material={M.zlLuff}>
              <cylinderGeometry args={[0.22, 0.22, 1, 14]} />
            </mesh>
            <mesh material={M.rod} position={[0, 0.25, 0]} scale={[0.75, 0.5, 0.75]}>
              <cylinderGeometry args={[0.22, 0.22, 1, 14]} />
            </mesh>
          </group>
        ))}
        {[0, 1, 2, 3].map((i) => (
          // a guy is a bundle of parallel pendant ropes
          <group key={i} ref={(el) => el && (guys.current[i] = el)}>
            {[-0.21, -0.07, 0.07, 0.21].map((x) => (
              <mesh key={x} position={[x, 0, 0]} material={M.rope}>
                <cylinderGeometry args={[0.035, 0.035, 1, 6]} />
              </mesh>
            ))}
          </group>
        ))}
        <group ref={head}>
          <Bake>
            <ZlHead />
          </Bake>
          {/* lattice wind boom: 51 m, + 30 m, + 30 m */}
          <group ref={wind} position={[0, 1.2, 1.4]}>
            {windLen.map((len, i) => (
              <group key={i} ref={(el) => el && (parts.current[i] = el)} position={[0, 0, windLen.slice(0, i).reduce((a, b) => a + b, 0)]}>
                <Lattice len={len} w={2.4} m={M.zlGreen} />
                {i === 0 && <Box s={[2.6, 0.2, 0.6]} m={M.zlGunDark} position={[0, -0.6, 0.5]} />}
              </group>
            ))}
          </group>
        </group>
      </group>
      {/* the wind boom's head sheave sits at the end of the last fitted piece */}
    </group>
  );
}

export function ZoomlionModel() {
  const pose = useRef<THREE.Group>(null);
  const upper = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  useFrame(() => {
    pose.current!.position.set(cr.x, 0, cr.z);
    pose.current!.rotation.y = cr.heading;
    const t = tilt.current!;
    t.position.y = cr.lift;
    t.rotation.x = -cr.pitch + (cr.tipEdge >= 0 ? Math.cos(cr.slew) * cr.tip : 0);
    t.rotation.z = cr.roll + (cr.tipEdge >= 0 ? -Math.sin(cr.slew) * cr.tip : 0);
    upper.current!.rotation.y = cr.slew;
    craneObj.upper = upper.current;
    craneObj.carrier = t;
  });
  return (
    <>
      <group ref={pose}>
        <Wheels />
        <group ref={tilt}>
          <SignalLamps />
          <Bake>
            <Carrier />
          </Bake>
          <Outriggers />
          <group ref={upper}>
            <Bake>
              <Upper />
            </Bake>
            <Counterweight />
            <Boom />
          </group>
        </group>
      </group>
      <HookBlock />
      <Ropes />
    </>
  );
}
