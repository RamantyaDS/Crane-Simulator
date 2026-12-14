// "Ujian SIO operator crane" (?misi=sio): an educational exam in three parts, scored like a practice test (it is NOT
// an official exam: the real SIO is issued by the Ministry of Manpower after training and a test by an appointed
// body, under Permenaker No. 8 Tahun 2020 on K3 pesawat angkat dan pesawat angkut).
//   1 P2H: the daily walk-around before operation; find the defects and decide whether the crane may work.
//   2 Teori: twelve questions on general crane safety (signals, load chart, RCL, power lines, rigging, wind).
//   3 Praktik: a 6 t test block from pad A through two gates (under the bars, between the posts) to box B, smoothly.
import { tipWorld, type Crane } from './crane';
import { LOADS, OBSTACLES, START, START_ZL, type LoadDef } from './site';

export interface P2H {
  id: string;
  area: string;
  ok: string;
  bad: string;
  critical: boolean;
}
export const P2H_ITEMS: P2H[] = [
  { id: 'ban', area: 'Ban & roda', ok: 'Semua ban terisi rata, mur roda lengkap.', bad: 'Ban gandar 3 kiri kempis, terlihat tertekan ke bawah.', critical: false },
  { id: 'hidrolik', area: 'Selang & silinder hidrolik', ok: 'Kering, tidak ada rembesan.', bad: 'Ada tetesan oli segar di bawah silinder luffing.', critical: true },
  { id: 'tali', area: 'Tali kawat (wire rope)', ok: 'Tidak ada kawat putus, tidak terjepit, pelumasan cukup.', bad: 'Beberapa kawat putus dan tali tampak gepeng (bird-caging) dekat drum.', critical: true },
  { id: 'kait', area: 'Hook & safety latch', ok: 'Safety latch menutup sendiri, hook tidak retak.', bad: 'Safety latch hook patah, tidak bisa menutup.', critical: true },
  { id: 'outrigger', area: 'Outrigger & pad', ok: 'Silinder dan pad utuh, pin pengunci lengkap.', bad: 'Satu pad outrigger retak, pin pengunci hilang.', critical: true },
  { id: 'rcl', area: 'RCL / load moment indicator', ok: 'Uji mandiri lulus, konfigurasi terbaca benar.', bad: 'Layar RCL error sensor panjang boom.', critical: true },
  { id: 'atb', area: 'Anti two-block', ok: 'Pemberat dan saklar berfungsi, alarm berbunyi saat diuji.', bad: 'Kabel saklar anti two-block putus.', critical: true },
  { id: 'lampu', area: 'Lampu & alarm', ok: 'Lampu kerja, rotator dan alarm mundur menyala.', bad: 'Lampu rotator mati.', critical: false },
  { id: 'apar', area: 'APAR (pemadam)', ok: 'APAR ada, tekanan di zona hijau, belum kedaluwarsa.', bad: 'Jarum tekanan APAR di zona merah.', critical: false },
  { id: 'oli', area: 'Oli mesin & air radiator', ok: 'Level di antara MIN dan MAX.', bad: 'Level oli mesin di bawah MIN.', critical: false },
];

export interface Question {
  q: string;
  a: string[];
  ok: number;
  why: string;
}
export const QUIZ: Question[] = [
  { q: 'Apa kepanjangan P2H yang dilakukan operator sebelum bekerja?', a: ['Pemeriksaan Harian sebelum operasi (Program Pemeriksaan Harian)', 'Perawatan 2 Harian', 'Pengecekan Hidrolik Harian', 'Prosedur Pengangkatan Harian'], ok: 0, why: 'P2H dilakukan setiap hari sebelum unit dioperasikan.' },
  { q: 'Radius kerja crane diukur dari…', a: ['Ujung boom ke tanah', 'Pusat putar (swing) crane ke pusat hook / beban', 'Kabin operator ke beban', 'Outrigger depan ke beban'], ok: 1, why: 'Load chart memakai radius dari sumbu putar ke garis tegak hook.' },
  { q: 'Isyarat tangan: lengan terentang ke samping, telapak menghadap bawah, digerakkan maju-mundur mendatar berarti…', a: ['Naik', 'Swing', 'STOP', 'Turunkan boom'], ok: 2, why: 'Itu isyarat STOP. Dua lengan dengan gerakan sama: STOP DARURAT.' },
  { q: 'Siapa yang boleh memberi isyarat STOP DARURAT kepada operator?', a: ['Hanya signalman yang ditunjuk', 'Hanya pengawas', 'Siapa saja yang melihat bahaya', 'Tidak ada, operator memutuskan sendiri'], ok: 2, why: 'Isyarat stop darurat dari siapa pun harus dipatuhi.' },
  { q: 'Fungsi anti two-block adalah…', a: ['Mencegah hook block tertarik membentur ujung boom', 'Mengunci swing', 'Mengukur berat beban', 'Menahan outrigger'], ok: 0, why: 'Two-block: hook block bertemu blok kepala boom; bisa memutus tali dan menjatuhkan beban.' },
  { q: 'Jarak aman minimum boom/beban ke jaringan listrik sampai 50 kV menurut ASME B30.5 / OSHA adalah…', a: ['1 m', '3,05 m (10 ft)', '1,5 m', 'Tidak ada batas jika memakai sarung tangan'], ok: 1, why: 'Untuk tegangan sampai 50 kV: 10 ft (3,05 m). Tegangan lebih tinggi butuh jarak lebih besar.' },
  { q: 'Beban di hook 9 t, kapasitas chart pada konfigurasi itu 10 t. Momen beban (RCL) menunjukkan…', a: ['90 %: mendekati batas, gerak pelan dan hati-hati', '9 %: aman sekali', '110 %: lockout', '45 %'], ok: 0, why: 'Persentase = beban / kapasitas. Di atas 90 % zona waspada, 100 % batas.' },
  { q: 'Mengapa outrigger harus dipasang penuh sesuai load chart?', a: ['Supaya crane lebih tinggi', 'Kapasitas di chart berlaku untuk bentangan outrigger tertentu; bentangan kurang menurunkan stabilitas', 'Supaya ban awet', 'Hanya untuk tampilan'], ok: 1, why: 'Chart outrigger penuh tidak berlaku untuk outrigger setengah atau di atas ban.' },
  { q: 'Gunanya matras / cribbing di bawah pad outrigger adalah…', a: ['Meratakan permukaan saja', 'Menyebar tekanan ke tanah supaya tidak amblas', 'Menahan karat', 'Supaya crane tidak bergeser saat jalan'], ok: 1, why: 'Tekanan pad bisa ratusan kPa; matras menyebarnya agar tanah kuat menahan.' },
  { q: 'Tag line dipakai untuk…', a: ['Mengangkat beban tambahan', 'Mengendalikan putaran dan ayunan beban dari jarak aman', 'Mengikat crane ke tanah', 'Mengukur radius'], ok: 1, why: 'Rigger memegang tag line, tidak boleh berdiri di bawah beban.' },
  { q: 'Saat angin melebihi batas yang diizinkan pabrikan, operator harus…', a: ['Mempercepat pekerjaan', 'Menghentikan pengangkatan dan menurunkan beban dengan aman', 'Menambah counterweight', 'Memanjangkan boom'], ok: 1, why: 'Batas angin tertera di manual / chart; beban luas sangat terpengaruh angin.' },
  { q: 'Bolehkah crane menyeret atau menarik beban menyamping (side loading)?', a: ['Boleh jika pelan', 'Tidak: boom dirancang untuk beban tegak, tarikan samping bisa merusak boom', 'Boleh jika beban ringan', 'Boleh di atas ban'], ok: 1, why: 'Tali hook harus tegak lurus di atas pusat berat beban sebelum diangkat.' },
];

export interface Course {
  a: { x: number; z: number };
  gates: { x: number; z: number; w: number; bar: number }[];
  b: { x: number; z: number };
  crane: { x: number; z: number; heading: number };
}
/** The practice course: along the yard's south strip, the crane north of it. */
export const COURSE: Course = {
  a: { x: 4, z: -52 },
  gates: [
    { x: 14, z: -52, w: 6, bar: 5 },
    { x: 24, z: -52, w: 6, bar: 5 },
  ],
  b: { x: 34, z: -52 },
  crane: { x: 19, z: -36, heading: Math.PI },
};

export const BLOCK: LoadDef = {
  id: 'ujiblok',
  name: 'Beban uji beton 6 t',
  kg: 6000,
  size: [2.0, 1.2, 2.0],
  cg: [0, 0.6, 0],
  points: [
    [-0.8, 1.2, -0.8],
    [0.8, 1.2, -0.8],
    [0.8, 1.2, 0.8],
    [-0.8, 1.2, 0.8],
  ],
  pairs: [[0, 1, 2, 3]],
  start: { x: COURSE.a.x, z: COURSE.a.z, yaw: 0, y: 0 },
  dest: { x: COURSE.b.x, z: COURSE.b.z, yaw: 0, y: 0, label: 'Kotak B (akhir ujian)' },
  note: 'Beban uji 6 t. Sling 4 kaki. Lewati dua gerbang (di antara tiang, di bawah palang), letakkan di kotak B.',
  look: 'slab',
};

/** The exam's course into the site tables (before the crane is created). */
export function applySio() {
  LOADS.splice(0, LOADS.length, BLOCK);
  Object.assign(START, COURSE.crane);
  Object.assign(START_ZL, COURSE.crane);
  for (const [i, g] of COURSE.gates.entries()) {
    for (const s of [-1, 1]) OBSTACLES.push({ id: `tiang gerbang ${i + 1}`, x: g.x, z: g.z + (s * g.w) / 2, hx: 0.15, hz: 0.15, yaw: 0, y0: 0, y1: g.bar + 0.3 });
    OBSTACLES.push({ id: `palang gerbang ${i + 1}`, x: g.x, z: g.z, hx: 0.12, hz: g.w / 2, yaw: 0, y0: g.bar, y1: g.bar + 0.3 });
  }
}

export const sio = {
  stage: 'intro' as 'intro' | 'p2h' | 'teori' | 'praktik' | 'hasil',
  defects: new Set<string>(),
  marks: new Map<string, boolean>(), // true = player says defective
  fit: null as null | boolean, // the player's verdict: may the crane work?
  answers: [] as number[],
  gate: 0,
  missed: 0,
  maxSway: 0,
  t0: 0,
  coll0: 0,
  lock0: 0,
  tPrak: 0,
  name: '',
};

/** Defects for this exam: two or three, at least one critical. */
export function newExam(rand = Math.random) {
  const crit = P2H_ITEMS.filter((p) => p.critical);
  const all = [...P2H_ITEMS];
  sio.defects = new Set([crit[Math.floor(rand() * crit.length)].id]);
  while (sio.defects.size < 2 + Math.floor(rand() * 2)) sio.defects.add(all[Math.floor(rand() * all.length)].id);
  sio.marks = new Map();
  sio.fit = null;
  sio.answers = [];
  sio.gate = 0;
  sio.missed = 0;
  sio.maxSway = 0;
  sio.stage = 'intro';
}

/** P2H score 0–100: each item right +8, the verdict (a critical defect means NOT fit) +20. */
export function p2hScore() {
  let s = 0;
  for (const p of P2H_ITEMS) if ((sio.marks.get(p.id) ?? false) === sio.defects.has(p.id)) s += 8;
  const shouldStop = [...sio.defects].some((id) => P2H_ITEMS.find((p) => p.id === id)!.critical);
  if (sio.fit === !shouldStop) s += 20;
  return s;
}
export const quizScore = () => Math.round((100 * QUIZ.filter((q, i) => sio.answers[i] === q.ok).length) / QUIZ.length);

export function startPraktik(c: Crane) {
  sio.stage = 'praktik';
  sio.t0 = c.time;
  sio.coll0 = c.collisions;
  sio.lock0 = c.lockouts;
}

/** Practice part: gates passed in order (low enough, between the posts), the sway of the block. */
export function stepSio(c: Crane) {
  if (sio.stage !== 'praktik') return null;
  const L = c.loads[0];
  if (!L) return null;
  if (L.state === 'air') {
    // sway: the rope's lean from the vertical under the boom head
    const t = tipWorld(c);
    const lean = (Math.atan2(Math.hypot(c.hook.x - t.x, c.hook.z - t.z), Math.max(1, t.y - c.hook.y)) * 180) / Math.PI;
    sio.maxSway = Math.max(sio.maxSway, lean);
    const g = COURSE.gates[sio.gate];
    if (g && Math.abs(L.x - g.x) < 0.8) {
      const ok = Math.abs(L.z - g.z) < g.w / 2 - 1 && L.y + L.def.size[1] < g.bar;
      if (!ok) sio.missed++;
      sio.gate++;
      return ok ? `Gerbang ${sio.gate} dilewati dengan benar.` : `Gerbang ${sio.gate} TIDAK dilewati dengan benar (lewat samping atau di atas palang).`;
    }
  }
  if (L.placed && c.attached < 0) {
    sio.tPrak = c.time - sio.t0;
    sio.stage = 'hasil';
    return 'Beban uji di kotak B. Ujian praktik selesai.';
  }
  return null;
}

/** Practice score 0–100. */
export function praktikScore(c: Crane) {
  let s = 100;
  s -= sio.missed * 15 + (COURSE.gates.length - Math.min(sio.gate, COURSE.gates.length)) * 15;
  s -= (c.collisions - sio.coll0) * 15;
  s -= (c.lockouts - sio.lock0) * 10;
  s -= Math.max(0, sio.maxSway - 6) * 3;
  s -= Math.max(0, (sio.tPrak - 300) / 15);
  return Math.max(0, Math.round(s));
}
export const total = (c: Crane) => Math.round(p2hScore() * 0.3 + quizScore() * 0.3 + praktikScore(c) * 0.4);
