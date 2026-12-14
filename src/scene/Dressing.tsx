// The yard's dressing (positions in sim/site.ts DRESS, solid for the crane): shipping containers stacked by the
// north fence, the material yard (rebar bundles on timbers, pipe stacks, pallets of bricks and cement), portable
// toilets and bins by the site cabins, two light towers, three flags at the gate and the K3 board. Everything of one
// material is one instanced mesh; the flags wave.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { DRESS } from '../sim/site';
import { NIGHT } from './Adaptive';

const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

function corrugated(col: string, name: string) {
  return canvasTex(512, 256, (g) => {
    g.fillStyle = col;
    g.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 10) {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(x, 0, 3, 256);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(x + 5, 0, 2, 256);
    }
    // rust streaks and the line's name
    for (let i = 0; i < 30; i++) {
      g.fillStyle = 'rgba(120,60,30,0.18)';
      g.fillRect(Math.random() * 512, 0, 2, 20 + Math.random() * 90);
    }
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = 'bold 54px Arial';
    g.fillText(name, 40, 150);
  });
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });

function materials() {
  return {
    cBlue: std({ map: corrugated('#2f5d8c', 'TRAKNUS'), metalness: 0.3, roughness: 0.6 }),
    cOrange: std({ map: corrugated('#c4642c', 'SAMUDERA'), metalness: 0.3, roughness: 0.6 }),
    cGreen: std({ map: corrugated('#3f7a4a', 'MERATUS'), metalness: 0.3, roughness: 0.6 }),
    white: std({ color: '#eeeeea', roughness: 0.5 }),
    dark: std({ color: '#222426', roughness: 0.7 }),
    glass: std({ color: '#26323b', roughness: 0.15, metalness: 0.4 }),
    rust: std({ color: '#7a4a2c', roughness: 0.9, metalness: 0.2 }),
    timber: std({ color: '#8a6a45' }),
    pipe: std({ color: '#3a3d40', metalness: 0.5, roughness: 0.5 }),
    pallet: std({ color: '#b08c5a' }),
    brick: std({ color: '#a8553a' }),
    cement: std({ color: '#cfc9bd' }),
    toilet: std({ color: '#2a63b5', roughness: 0.5 }),
    binG: std({ color: '#3c8a3c' }),
    binY: std({ color: '#d9b72a' }),
    yellow: std({ color: '#e0b21e', roughness: 0.6 }),
    lamp: std({ color: '#f5f1e0', emissive: '#fff2c8', emissiveIntensity: NIGHT ? 2.5 : 0.1 }),
    steel: std({ color: '#9aa1a6', metalness: 0.5, roughness: 0.45 }),
    board: std({
      map: canvasTex(512, 320, (g) => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, 512, 320);
        g.fillStyle = '#1f8a3c';
        g.fillRect(0, 0, 512, 90);
        g.beginPath();
        g.fillStyle = '#ffffff';
        g.arc(60, 45, 30, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#1f8a3c';
        g.fillRect(52, 22, 16, 46);
        g.fillRect(37, 37, 46, 16);
        g.fillStyle = '#ffffff';
        g.font = 'bold 34px Arial';
        g.fillText('UTAMAKAN K3', 110, 58);
        g.fillStyle = '#1b1b1b';
        g.font = 'bold 28px Arial';
        ['Wajib APD: helm, rompi,', 'sepatu safety', 'Dilarang berdiri di bawah', 'beban yang diangkat'].forEach((t, i) => g.fillText(t, 24, 140 + i * 42));
      }),
    }),
  };
}
type Mats = ReturnType<typeof materials>;
type Part = { g: 'box' | 'cyl'; m: keyof Mats; p: [number, number, number]; s: [number, number, number]; rz?: number; rx?: number };

/** Parts of each kind in its own frame (x along its length, y up). */
function parts(k: string, i: number): Part[] {
  const B = (m: keyof Mats, x: number, y: number, z: number, w: number, h: number, d: number): Part => ({ g: 'box', m, p: [x, y, z], s: [w, h, d] });
  const C = (m: keyof Mats, x: number, y: number, z: number, dia: number, len: number, rz = 0, rx = 0): Part => ({ g: 'cyl', m, p: [x, y, z], s: [dia, len, dia], rz, rx });
  switch (k) {
    case 'container':
    case 'container2': {
      const m = (['cBlue', 'cOrange', 'cGreen'] as const)[i % 3];
      const y = k === 'container2' ? 2.6 : 0;
      return [B(m, 0, y + 1.3, 0, 6.06, 2.59, 2.44), B('dark', 3.04, y + 1.3, 0, 0.04, 2.4, 2.3)];
    }
    case 'pickup':
      return [B('white', 0.9, 0.95, 0, 3.4, 0.7, 1.85), B('white', -0.8, 1.35, 0, 1.9, 0.9, 1.8), B('glass', -0.4, 1.5, 0, 1.3, 0.5, 1.82), B('dark', -2.5, 0.75, 0, 0.2, 0.5, 1.8), ...[-1.6, 1.5].flatMap((x) => [C('dark', x, 0.38, 0.85, 0.76, 0.28, 0, Math.PI / 2), C('dark', x, 0.38, -0.85, 0.76, 0.28, 0, Math.PI / 2)])];
    case 'rebar':
      return [B('timber', -4, 0.1, 0, 0.2, 0.2, 2.2), B('timber', 0, 0.1, 0, 0.2, 0.2, 2.2), B('timber', 4, 0.1, 0, 0.2, 0.2, 2.2), ...[-0.7, 0, 0.7].map((z) => C('rust', 0, 0.45, z, 0.5, 12, Math.PI / 2))];
    case 'pipes': {
      const out: Part[] = [B('timber', -3, 0.1, 0, 0.2, 0.2, 2.6), B('timber', 3, 0.1, 0, 0.2, 0.2, 2.6)];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5 - r; c++) out.push(C('pipe', 0, 0.45 + r * 0.42, -1 + c * 0.48 + r * 0.24, 0.46, 9, Math.PI / 2));
      return out;
    }
    case 'pallets':
      return [B('pallet', -1.05, 0.08, 0, 2, 0.16, 2.3), B('pallet', 1.05, 0.08, 0, 2, 0.16, 2.3), B('brick', -1.05, 0.6, 0, 1.8, 0.9, 2.1), B('cement', 1.05, 0.5, 0, 1.8, 0.7, 2.1), B('cement', 1.05, 0.95, 0, 1.5, 0.2, 1.8)];
    case 'toilet':
      return [B('toilet', 0, 1.15, 0, 1.15, 2.3, 1.15), B('white', 0, 2.35, 0, 1.25, 0.1, 1.25), B('dark', 0, 1.1, 0.58, 0.6, 1.9, 0.02)];
    case 'bins':
      return [B('binG', -0.6, 0.55, 0, 1.0, 1.1, 0.9), B('binY', 0.6, 0.55, 0, 1.0, 1.1, 0.9)];
    case 'lighttower':
      return [B('yellow', 0, 0.75, 0, 2.2, 1.0, 1.5), C('dark', -0.8, 0.3, 0.75, 0.6, 0.25, 0, Math.PI / 2), C('dark', -0.8, 0.3, -0.75, 0.6, 0.25, 0, Math.PI / 2), C('steel', 0.4, 4.6, 0, 0.18, 7.6), B('steel', 0.4, 8.5, 0, 0.2, 0.2, 2.2), ...[-0.75, 0.75].map((z) => B('lamp', 0.55, 8.7, z, 0.12, 0.6, 0.6))];
    case 'flag':
      return [C('steel', 0, 4, 0, 0.09, 8), C('steel', 0, 8.05, 0, 0.16, 0.1)];
    case 'board':
      return [B('board', 0, 2.3, 0, 4.8, 2.0, 0.08), B('steel', -2.2, 1.6, -0.08, 0.12, 3.2, 0.12), B('steel', 2.2, 1.6, -0.08, 0.12, 3.2, 0.12)];
  }
  return [];
}

const FLAG_COLS = [
  (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#d81e24';
    g.fillRect(0, 0, 128, 43);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 43, 128, 43);
  },
  (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#1f8a3c';
    g.fillRect(0, 0, 128, 86);
    g.fillStyle = '#ffffff';
    g.fillRect(56, 16, 16, 54);
    g.fillRect(37, 35, 54, 16);
  },
  (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#c9201f';
    g.fillRect(0, 0, 128, 86);
    g.fillStyle = '#ffffff';
    g.font = 'bold 22px Arial';
    g.fillText('TRAKNUS', 14, 52);
  },
];

export function Dressing() {
  const mats = useMemo(materials, []);
  const meshes = useMemo(() => {
    const groups = new Map<string, THREE.Matrix4[]>();
    const geos = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14) };
    const base = new THREE.Matrix4();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    DRESS.forEach((d, i) => {
      base.makeRotationY(-d.yaw).setPosition(d.x, 0, d.z);
      for (const p of parts(d.k, i)) {
        q.setFromEuler(e.set(p.rx ?? 0, 0, p.rz ?? 0));
        m.compose(new THREE.Vector3(...p.p), q, new THREE.Vector3(...p.s));
        const key = `${p.g}|${p.m}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(base.clone().multiply(m));
      }
    });
    return [...groups.entries()].map(([key, list]) => {
      const [g, mk] = key.split('|') as ['box' | 'cyl', keyof Mats];
      const im = new THREE.InstancedMesh(geos[g], mats[mk], list.length);
      list.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.castShadow = im.receiveShadow = true;
      im.computeBoundingSphere();
      return im;
    });
  }, [mats]);
  const flags = useMemo(
    () =>
      DRESS.filter((d) => d.k === 'flag').map((d, i) => {
        const geo = new THREE.PlaneGeometry(1.8, 1.2, 12, 1);
        geo.translate(0.9, 0, 0);
        const mat = new THREE.MeshStandardMaterial({ map: canvasTex(128, 86, FLAG_COLS[i % 3]), side: THREE.DoubleSide, roughness: 0.8 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(d.x + 0.05, 7.3, d.z);
        mesh.castShadow = true;
        return { mesh, rest: geo.attributes.position.array.slice() as Float32Array };
      }),
    [],
  );
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current += dt;
    for (const f of flags) {
      const pos = f.mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = f.rest[i * 3];
        pos.setZ(i, Math.sin(x * 3 - t.current * 6) * 0.12 * x);
      }
      pos.needsUpdate = true;
    }
  });
  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
      {flags.map((f, i) => (
        <primitive key={`f${i}`} object={f.mesh} />
      ))}
    </group>
  );
}
