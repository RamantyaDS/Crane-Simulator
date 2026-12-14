// Weather around the camera, all on the GPU (no per-frame CPU work): rain streaks falling and wrapping in a box that
// follows the camera, or dust puffs blown along the wind. Chosen in Tampilan (weatherMode.ts).
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { cr } from '../store';
import { WEATHER } from './weatherMode';

const BOX = 60; // m, the cube of weather round the camera

function particles(n: number, size: [number, number], color: string, opacity: number, fall: number, blow: number) {
  const geo = new THREE.InstancedBufferGeometry();
  const base = new THREE.PlaneGeometry(size[0], size[1]);
  geo.index = base.index;
  geo.attributes.position = base.attributes.position;
  geo.attributes.uv = base.attributes.uv;
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = n;
  const u = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 seed; uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; varying vec2 vUv; varying float vA;
void main() {
  vUv = uv;
  float B = ${BOX.toFixed(1)};
  // each particle drifts through the box and wraps, so the box can follow the camera without popping
  vec3 p = seed.xyz * B;
  p.y -= uTime * ${fall.toFixed(2)} * (0.8 + seed.w * 0.4);
  p.xz += uWind * uTime * ${blow.toFixed(2)} * (0.7 + seed.w * 0.6);
  p = mod(p - uCam + B * 0.5, B) + uCam - B * 0.5;
  // billboard about y (streaks stay vertical, leaning with the wind)
  vec3 toCam = normalize(vec3(cameraPosition.x - p.x, 0.0, cameraPosition.z - p.z));
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
  vec3 up = normalize(vec3(uWind.x * ${(blow * 0.02).toFixed(3)}, 1.0, uWind.y * ${(blow * 0.02).toFixed(3)}));
  vec3 w = p + right * position.x + up * position.y;
  vA = 1.0 - smoothstep(B * 0.3, B * 0.5, distance(p, uCam));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying float vA;
void main() {
  float e = 1.0 - smoothstep(0.2, 0.5, length(vUv - 0.5));
  gl_FragColor = vec4(uColor, uOpacity * e * vA);
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, u };
}

export function Weather() {
  const camera = useThree((s) => s.camera);
  const fx = useMemo(() => (WEATHER === 'hujan' ? particles(3000, [0.025, 0.8], '#d2dbe2', 0.55, 16, 0.2) : WEATHER === 'berangin' ? particles(260, [1.6, 1.0], '#b9a88a', 0.18, -0.15, 0.8) : null), []);
  useFrame(({ clock }) => {
    if (!fx) return;
    fx.u.uTime.value = clock.elapsedTime;
    fx.u.uCam.value.copy(camera.position);
    // the wind blows from the north-east, as strong as the crane's wind
    const w = Math.max(1, cr.wind);
    fx.u.uWind.value.set(-0.6 * w, 0.8 * w);
  });
  return fx ? <primitive object={fx.mesh} /> : null;
}
