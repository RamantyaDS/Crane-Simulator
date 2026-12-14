// The cars of Central Jakarta: one instanced body and one cabin per car, coloured from a city palette (lots of
// white, silver and black, some taxis and red), moved from the traffic sim every frame.
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { edgePose, traffic } from '../../sim/traffic';

const PAL = ['#f2f2ee', '#c9ccd0', '#1d1f22', '#f2f2ee', '#3f6fb0', '#9a1d1d', '#e0e0dc', '#4fae4a'];

export function Traffic() {
  const { body, cab } = useMemo(() => {
    const n = Math.max(1, traffic.cars.length);
    const bodyGeo = new THREE.BoxGeometry(1.8, 0.75, 4.4);
    bodyGeo.translate(0, 0.55, 0);
    const cabGeo = new THREE.BoxGeometry(1.6, 0.6, 2.3);
    cabGeo.translate(0, 1.2, -0.2);
    const body = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.4 }), n);
    const cab = new THREE.InstancedMesh(cabGeo, new THREE.MeshStandardMaterial({ color: '#2a3540', roughness: 0.15, metalness: 0.5 }), n);
    const c = new THREE.Color();
    traffic.cars.forEach((car, i) => body.setColorAt(i, c.set(PAL[car.col % PAL.length])));
    for (const m of [body, cab]) {
      m.castShadow = true;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    return { body, cab };
  }, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    traffic.cars.forEach((car, i) => {
      const p = edgePose(traffic.edges[car.e], car.s, car.k);
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(0, p.yaw, 0);
      o.updateMatrix();
      body.setMatrixAt(i, o.matrix);
      cab.setMatrixAt(i, o.matrix);
    });
    body.instanceMatrix.needsUpdate = true;
    cab.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <primitive object={body} />
      <primitive object={cab} />
    </>
  );
}
