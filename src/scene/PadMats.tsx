// Mats under the outrigger pads: once the beams are out, the crew lays a steel mat on timber cribbing under each
// pad (bigger for the 4 000 t crane), spreading the pad load into the ground or the road.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { pads } from '../sim/crane';
import { toWorld } from '../sim/geom';
import { SPEC } from '../sim/spec';
import { cr } from '../store';

export function PadMats() {
  const big = SPEC.bigView;
  const S = big ? 4.2 : 2.4;
  const { steel, timber } = useMemo(() => {
    const steel = new THREE.InstancedMesh(new THREE.BoxGeometry(S, 0.14, S), new THREE.MeshStandardMaterial({ color: '#3f4448', metalness: 0.5, roughness: 0.55 }), 4);
    const tGeo = new THREE.BoxGeometry(S * 1.1, 0.2, 0.3);
    const timber = new THREE.InstancedMesh(tGeo, new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.9 }), 4 * 5);
    for (const m of [steel, timber]) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
    }
    return { steel, timber };
  }, [S]);
  const g = useRef<THREE.Group>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    // laid when the beams are more than halfway out
    const out = !SPEC.crawler && cr.beam > SPEC.outrigger.full.x * 0.5;
    g.current!.visible = out;
    if (!out) return;
    pads(cr).forEach(([x, z], i) => {
      const [wx, wz] = toWorld(cr.x, cr.z, cr.heading, x, z);
      for (let k = 0; k < 5; k++) {
        o.position.set(wx, 0.1, wz);
        o.rotation.set(0, cr.heading, 0);
        o.translateZ((k - 2) * (S / 5));
        o.updateMatrix();
        timber.setMatrixAt(i * 5 + k, o.matrix);
      }
      o.position.set(wx, 0.27, wz);
      o.rotation.set(0, cr.heading, 0);
      o.updateMatrix();
      steel.setMatrixAt(i, o.matrix);
    });
    steel.instanceMatrix.needsUpdate = true;
    timber.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={g}>
      <primitive object={steel} />
      <primitive object={timber} />
    </group>
  );
}
