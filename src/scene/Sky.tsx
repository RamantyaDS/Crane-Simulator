// The sky of the standalone site: a dome round the camera, deep blue overhead fading into the haze at the horizon
// (the fog's colour, so the far fields melt into it), the sun with its glow, and a few soft clouds drifting slowly.
// Night is near black with stars; rain is low grey cloud. Drawn once per frame as one mesh + one instanced sprite set.
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { NIGHT } from './Adaptive';
import { WEATHER } from './weatherMode';

/** Where the sun is (also the shadow light's direction and the environment's bright spot). */
export const SUN_DIR = new THREE.Vector3(40, 26, 25).normalize();

export const HORIZON = new THREE.Color(NIGHT ? '#0a111d' : WEATHER === 'hujan' ? '#9aa3a9' : '#c9d6df');
const ZENITH = new THREE.Color(NIGHT ? '#02050c' : WEATHER === 'hujan' ? '#6e7880' : '#2f6fc4');
const GLOW = new THREE.Color('#fff1d0');

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  // puffs: overlapping soft discs, brighter on top, a little grey underneath
  for (let i = 0; i < 26; i++) {
    const x = 40 + Math.random() * 176;
    const y = 50 + Math.random() * 40 - Math.abs(x - 128) * 0.12;
    const r = 18 + Math.random() * 26;
    const grd = g.createRadialGradient(x, y - r * 0.3, 1, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.6, 'rgba(240,244,248,0.55)');
    grd.addColorStop(1, 'rgba(225,232,240,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function SkyDome() {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => {
    gl.toneMappingExposure = NIGHT ? 1 : 0.92;
  }, [gl]);
  const { dome, clouds } = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uZenith: { value: ZENITH }, uHorizon: { value: HORIZON }, uSun: { value: SUN_DIR }, uGlow: { value: GLOW }, uSunAmt: { value: NIGHT || WEATHER === 'hujan' ? 0 : 1 } },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uGlow; uniform float uSunAmt;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.5));
  col = mix(col, uHorizon, smoothstep(0.02, -0.08, d.y));
  float s = max(dot(d, normalize(uSun)), 0.0);
  col += uGlow * (pow(s, 6.0) * 0.25 + pow(s, 80.0) * 0.6) * uSunAmt;
  col = mix(col, uGlow * 3.0, smoothstep(0.9993, 0.9997, s) * uSunAmt);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 16), mat);
    dome.frustumCulled = false;
    dome.renderOrder = -2;
    // a ring of clouds far off (no fog on them; they fade into the haze by colour)
    const N = NIGHT ? 0 : WEATHER === 'hujan' ? 26 : 14;
    const cm = new THREE.MeshBasicMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, fog: false, color: WEATHER === 'hujan' ? '#9da5ab' : '#ffffff' });
    const clouds = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.5), cm, Math.max(1, N));
    clouds.count = N;
    clouds.frustumCulled = false;
    clouds.renderOrder = -1;
    clouds.userData.seeds = Array.from({ length: N }, (_, i) => ({ a: (i / N) * Math.PI * 2 + Math.random() * 0.4, el: 0.08 + Math.random() * (WEATHER === 'hujan' ? 0.1 : 0.22), s: 260 + Math.random() * 260 }));
    return { dome, clouds };
  }, []);
  useLayoutEffect(() => {
    scene.background = HORIZON.clone();
  }, [scene]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    dome.position.copy(camera.position);
    const seeds = clouds.userData.seeds as { a: number; el: number; s: number }[];
    const R = 900;
    seeds.forEach((sd, i) => {
      const a = sd.a + clock.elapsedTime * 0.002;
      o.position.set(camera.position.x + Math.cos(a) * Math.cos(sd.el) * R, camera.position.y * 0 + Math.sin(sd.el) * R, camera.position.z + Math.sin(a) * Math.cos(sd.el) * R);
      o.lookAt(camera.position.x, o.position.y, camera.position.z);
      o.scale.set(sd.s, sd.s, 1);
      o.updateMatrix();
      clouds.setMatrixAt(i, o.matrix);
    });
    clouds.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <primitive object={dome} />
      <primitive object={clouds} />
    </>
  );
}
