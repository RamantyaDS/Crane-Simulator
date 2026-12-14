// The practice course of the SIO exam: pad A, two striped gates (posts and a bar at 5 m), box B.
import { Billboard, Text } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import { COURSE } from '../sim/sio';

export function SioCourse() {
  const m = useMemo(
    () => ({
      post: new THREE.MeshStandardMaterial({ color: '#f2c21a', roughness: 0.5 }),
      bar: new THREE.MeshStandardMaterial({ color: '#d92b2b', roughness: 0.5 }),
      pad: new THREE.MeshBasicMaterial({ color: '#2fd27a', transparent: true, opacity: 0.6, depthWrite: false }),
    }),
    [],
  );
  return (
    <group>
      {COURSE.gates.map((g, i) => (
        <group key={i} position={[g.x, 0, g.z]}>
          {[-1, 1].map((s) => (
            <mesh key={s} material={m.post} position={[0, (g.bar + 0.3) / 2, (s * g.w) / 2]} castShadow>
              <boxGeometry args={[0.3, g.bar + 0.3, 0.3]} />
            </mesh>
          ))}
          <mesh material={m.bar} position={[0, g.bar + 0.15, 0]} castShadow>
            <boxGeometry args={[0.24, 0.3, g.w]} />
          </mesh>
          <Billboard position={[0, g.bar + 1.4, 0]}>
            <Text fontSize={0.8} color="#ffffff" outlineWidth={0.05} outlineColor="#222">
              {`Gerbang ${i + 1}`}
            </Text>
          </Billboard>
        </group>
      ))}
      {[
        ['A', COURSE.a],
        ['B', COURSE.b],
      ].map(([n, p]) => (
        <group key={n as string} position={[(p as { x: number }).x, 0.05, (p as { z: number }).z]}>
          <mesh material={m.pad} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.8, 2.1, 4, 1, Math.PI / 4]} />
          </mesh>
          <Billboard position={[0, 3, 0]}>
            <Text fontSize={1.1} color="#2fd27a" outlineWidth={0.05} outlineColor="#111">
              {n as string}
            </Text>
          </Billboard>
        </group>
      ))}
    </group>
  );
}
