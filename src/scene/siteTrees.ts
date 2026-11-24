// Where the site's trees stand: a ring outside the fence, [x, trunk height, z], clear of the wind boom's assembly strip.
import { JIB_LAYDOWN } from '../sim/site';

const J = JIB_LAYDOWN;
const inStrip = (x: number, z: number) => {
  const t = (x - J.x) * J.dx + (z - J.z) * J.dz;
  const off = Math.abs((x - J.x) * J.dz - (z - J.z) * J.dx);
  return t > 0 && t < J.from + J.len + 6 && off < J.w + 5;
};

export const SITE_TREES: [number, number, number][] = [];
for (let i = 0; i < 40; i++) {
  const a = (i / 40) * Math.PI * 2;
  const t: [number, number, number] = [Math.cos(a) * (85 + (i % 3) * 6), 4 + (i % 4), Math.sin(a) * (80 + (i % 5) * 5)];
  if (!inStrip(t[0], t[2])) SITE_TREES.push(t);
}
