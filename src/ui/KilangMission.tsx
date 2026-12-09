// Panels of "Misi Kilang": the stage, the clock and the wind forecast, the mat choice, the ground pressure, the tailing
// rope's lean, the superlift tray and the stability margin, the radio, and the score when the reactor stands.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { prefs } from '../input';
import { radius, stabilityMargin } from '../sim/crane';
import { CW_OPTS, LIFT_HOURS, LIFT_LIMIT, MATS, MAT_ZONE, PICK, RAISE_DEG, RAISE_LIMIT, SPOTS, START_HOUR, TAIL, TAIL_FAIL, TAIL_WARN, clockText, groundCheck, kl, planChecks, planDeviations, planFigures, liftKg, score, signPlan, skipCrew, spot, toggleTray, waitWind, windAt } from '../sim/kilang';
import { cr, resetAll, useUI } from '../store';

const STAGE: Record<string, string> = {
  rencana: '0 · Susun lift plan',
  pasang: '1 · Kru memasang matras',
  rakit: '2 · Rakit boom ganda 96 m',
  naik: '2 · Naikkan boom',
  jalan: '3 · Jalan ke titik angkat',
  angkat: '4 · Tandem upending & set reaktor',
  selesai: 'Selesai',
};
const f1 = (n: number) => n.toFixed(1).replace('.', ',');
const t = (kg: number) => Math.round(kg / 1000).toLocaleString('id-ID');
const hh = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}.${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

function hint() {
  if (cr.failed) return 'Kecelakaan. Tekan Mulai ulang.';
  const L = cr.loads[0];
  const up = L.up ?? 1;
  const deg = Math.round((cr.angle * 180) / Math.PI);
  switch (kl.phase) {
    case 'rencana':
      return 'Isi lift plan di tengah layar. Semua cek harus hijau sebelum tanda tangan, atau tanggung risikonya.';
    case 'pasang':
      return 'Kru memasang matras. Tunggu, atau lewati (jam ikut maju).';
    case 'rakit':
      return 'Kru merakit seksi lattice boom ganda di atas cribbing. Tunggu, atau lewati (±3 jam).';
    case 'naik':
      if (cr.engine === 'off') return 'Hidupkan mesin (I), lalu Tab ke mode crane.';
      return cr.wind > RAISE_LIMIT ? `Angin ${f1(cr.wind)} m/s, batas menaikkan boom ${RAISE_LIMIT} m/s: tunggu reda (tombol Tunggu angin).` : `Mode crane, tahan W: naikkan boom sampai ${RAISE_DEG}° (sekarang ${deg}°). Pantau margin stabilitas.`;
    case 'jalan': {
      const d = Math.hypot(cr.x - spot().x, cr.z - spot().z);
      if (cr.hook.y < 3) return 'Hoist hook block dari tanah dulu (R, mode crane), lalu Tab ke mode jalan.';
      return `Mode jalan: crawler pelan di atas matras ke lingkaran LIFT PLAN (${Math.round(d)} m lagi). A/D memutar di tempat, Q maju. Jangan keluar dari matras.`;
    }
    case 'angkat': {
      if (cr.cw !== kl.plan.cw && cr.cwTarget === cr.cw && !kl.liftAt) return `Tab Setup: ballast superlift ${t(kl.plan.cw * 1000)} t sesuai lift plan (boom harus lurus di depan: swing dulu).`;
      if (cr.cwTarget !== cr.cw) return 'Counterweight superlift sedang dimuat…';
      if (cr.attached < 0 && !L.placed) return `Swing ke reaktor (timur), radius ${f1(Math.hypot(PICK.x - cr.x, PICK.z - cr.z))} m, hook di atas trunnion atas lalu turunkan (F): rigger memasang lifting beam otomatis.`;
      if (L.state === 'rest' && up === 0 && kl.clock < kl.plan.hour - 0.25) return `Jadwal angkat di lift plan jam ${hh(kl.plan.hour)}: tunggu (tombol Tunggu).`;
      if (L.state === 'rest' && up === 0 && kl.trayH < 1) return kl.trayCmd > 0 ? 'Tray sedang diangkat…' : `Hoist pelan (R) sampai sling tegang (beban hook ±1 500–1 800 t), lalu angkat tray superlift (K). Beban hook ${t(cr.hookKg)} t.`;
      if (up > 0 && up < 1) return up > 0.65 ? `Menjelang tegak kaki reaktor bergerak cepat: hoist PELAN (C = presisi). Tali tailing ${f1(kl.tail.deg)}° (batas ${TAIL_FAIL}°).` : `Upending: hoist (R), tailing crane mengikuti kaki. ${Math.round(up * 100)}% tegak.`;
      if (up === 1 && kl.tail.on) return 'Reaktor tegak. TUNGGU operator tailing melepas tailing frame sebelum mengangkat penuh.';
      if (!L.placed && L.state === 'rest') return 'Hoist (R) sampai reaktor terangkat ±3 m.';
      if (!L.placed) return `Swing ke pondasi R-101 (utara, radius ${f1(Math.hypot(L.def.dest.x - cr.x, L.def.dest.z - cr.z))} m, sekarang ${f1(radius(cr))} m), turunkan pelan (C presisi): rigger menuntun.`;
      if (kl.trayH > 0) return `Reaktor menapak. Kendurkan sedikit sampai beban hook ±2 000 t (sekarang ${t(cr.hookKg)} t), lalu TURUNKAN TRAY (K) sebelum beban habis!`;
      return 'Tray di blok. Kendurkan hook (F) sampai sling kendur: rigger melepas lifting beam.';
    }
  }
  return '';
}

/** Hourly wind of the day's forecast, 07–17: bars against the lift plan's limit. */
function Forecast() {
  const hours = Array.from({ length: 21 }, (_, i) => START_HOUR + i * 0.5);
  return (
    <div className="forecast" title="Prakiraan angin di ujung boom">
      {hours.map((h) => {
        const w = windAt(h);
        const now = Math.abs(h - kl.clock) < 0.25;
        return <i key={h} style={{ height: `${Math.min(100, (w / 14) * 100)}%` }} className={`${w > LIFT_LIMIT ? 'bad' : ''} ${now ? 'now' : ''}`} />;
      })}
      <b style={{ bottom: `${(LIFT_LIMIT / 14) * 100}%` }} />
      <span>07</span>
      <span>12</span>
      <span>17</span>
    </div>
  );
}

export function KilangMission() {
  useUI((s) => s.tick);
  const g = groundCheck(cr);
  const m = kl.trayH > 0 || kl.phase === 'angkat' ? stabilityMargin(cr) : null;
  const L = cr.loads[0];
  const busy = cr.attached >= 0 && (L.state === 'air' || ((L.up ?? 1) > 0 && (L.up ?? 1) < 1));
  const sc = score(cr);
  return (
    <section className="mission city kilang">
      <header>
        <b>{STAGE[kl.phase]}</b>
        <span>Jam {clockText()}</span>
      </header>
      <div className="mstats">
        <span className={cr.wind > (kl.phase === 'naik' ? RAISE_LIMIT : LIFT_LIMIT) ? 'bad' : ''}>Angin {f1(cr.wind)} m/s</span>
        <span className={g.soil > g.cap ? 'bad' : ''}>
          Tanah {Math.round(g.soil)}/{g.cap} kPa
        </span>
        <span>Poin {sc.pts}</span>
      </div>
      <Forecast />
      {kl.phase === 'angkat' && (
        <div className="mstats">
          <span className={kl.tail.deg > TAIL_WARN ? 'bad' : ''}>Tailing {kl.tail.on ? `${f1(kl.tail.deg)}° · ${t(kl.tail.kg)} t` : 'lepas'}</span>
          <span className={kl.trayH > 0 && kl.trayH < 1 ? 'warn' : ''}>Tray {kl.trayH >= 1 ? 'GANTUNG' : kl.trayH > 0 ? `${Math.round(kl.trayH * 100)}%` : 'di blok'}</span>
          {m && <span className={m.ratio < 1.25 ? 'bad' : ''}>Stabil {m.ratio > 9 ? '>900' : Math.round(m.ratio * 100)}% {m.back ? 'blk' : 'dpn'}</span>}
        </div>
      )}
      <p className="hint">{hint()}</p>
      {prefs.precise && <p className="hint">Mode presisi ON (C): tuas ¼.</p>}
      {kl.phase !== 'rencana' && <p className="hint plannote">Lift plan: titik {spot().name.split(' ')[0]} · ballast {t(kl.plan.cw * 1000)} t · angkat {hh(kl.plan.hour)}{kl.plan.faults ? ` · ${kl.plan.faults} catatan merah` : ''}</p>}
      <ul className="radio" aria-live="polite">
        {kl.radio.slice(-2).map((r, i) => (
          <li key={i}>
            <b>{r.from}:</b> {r.text}
          </li>
        ))}
      </ul>
      <div className="mbtns">
        {(kl.phase === 'pasang' || kl.phase === 'rakit') && (
          <button className="skip" onClick={() => skipCrew(cr)}>
            Lewati (jam maju)
          </button>
        )}
        {(kl.phase === 'naik' || kl.phase === 'jalan' || kl.phase === 'angkat') && !busy && (
          <button className="skip" onClick={() => waitWind(cr)}>
            Tunggu {kl.phase === 'angkat' && kl.clock < kl.plan.hour ? 'jadwal' : 'angin reda'}
          </button>
        )}
        {kl.phase === 'angkat' && (
          <button className={`skip ${kl.trayH >= 1 ? 'on' : ''}`} onClick={() => toggleTray(cr)}>
            Tray superlift {kl.trayH >= 1 || kl.trayCmd > 0 ? 'turunkan' : 'angkat'} (K)
          </button>
        )}
        <button className={`skip ${prefs.precise ? 'on' : ''}`} onClick={() => (prefs.precise = !prefs.precise)}>
          Presisi (C)
        </button>
      </div>
      {kl.phase === 'rencana' && createPortal(<LiftPlanEditor />, document.body)}
    </section>
  );
}

/** Top view of the lift pad: the mats, the reactor lying on its SPMT, the foundation, the tailing crane, the three
 *  spots and, from the chosen one, the pick and set radii. North (+z) up. */
function PlanSketch() {
  const s = spot();
  const d = cr.loads[0].def.dest;
  const f = planFigures(cr);
  const y = (z: number) => -z;
  return (
    <svg className="sketch" viewBox="-22 76 92 92" role="img" aria-label="Sketsa lift plan tampak atas">
      <rect x={MAT_ZONE.x0} y={y(MAT_ZONE.z1)} width={MAT_ZONE.x1 - MAT_ZONE.x0} height={MAT_ZONE.z1 - MAT_ZONE.z0} className="mats" />
      <rect x={22} y={y(-106.8)} width={42} height={6.4} rx={3.2} className="vessel" />
      <rect x={d.x - 4.5} y={y(d.z + 4.5)} width={9} height={9} className="found" />
      <circle cx={TAIL.x} cy={y(TAIL.z)} r={3} className="tail" />
      {SPOTS.map((p, i) => (
        <g key={i} className={i === kl.plan.spot ? 'on' : 'off'}>
          <rect x={p.x - 7.5} y={y(p.z + 8.2)} width={15} height={16.4} className="crawler" />
          <text x={p.x} y={y(p.z) + 1.5}>
            {p.name[0]}
          </text>
        </g>
      ))}
      <line x1={s.x} y1={y(s.z)} x2={PICK.x} y2={y(PICK.z)} className="rad" />
      <line x1={s.x} y1={y(s.z)} x2={d.x} y2={y(d.z)} className="rad" />
      <text x={(s.x + PICK.x) / 2 - 2} y={y((s.z + PICK.z) / 2) - 2} className="lbl">
        {f1(f.pick.r)} m
      </text>
      <text x={(s.x + d.x) / 2 + 1} y={y((s.z + d.z) / 2)} className="lbl">
        {f1(f.set.r)} m
      </text>
      <text x={43} y={y(-117)} className="lbl">reaktor rebah</text>
      <text x={d.x - 4.5} y={y(d.z + 6)} className="lbl">pondasi R-101</text>
      <text x={TAIL.x + 4} y={y(TAIL.z) + 1} className="lbl">tailing</text>
      <text x={-20} y={y(-172)} className="lbl">matras · U ↑</text>
    </svg>
  );
}

function Seg<T extends string | number>({ value, opts, set }: { value: T; opts: { v: T; label: string; sub?: string }[]; set: (v: T) => void }) {
  return (
    <div className="seg">
      {opts.map((o) => (
        <button key={String(o.v)} className={o.v === value ? 'on' : ''} aria-pressed={o.v === value} onClick={() => set(o.v)}>
          <b>{o.label}</b>
          {o.sub && <span>{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

function LiftPlanEditor() {
  const [, bump] = useState(0);
  const p = kl.plan;
  const set = (patch: Partial<typeof p>) => {
    Object.assign(p, patch);
    bump((n) => n + 1);
  };
  const checks = planChecks(cr);
  const bad = checks.filter((c) => !c.ok).length;
  return (
    <div className="liftplan" role="dialog" aria-label="Lift plan">
      <h2>Lift plan · reaktor R-101</h2>
      <p className="sub">
        Beban hook {t(liftKg(cr))} t (reaktor + lifting beam + hook block). Isi rencana, periksa hitungannya, lalu tanda tangani: kru bekerja sesuai rencana ini.
      </p>
      <div className="lpgrid">
        <div>
          <h3>Matras</h3>
          <Seg value={p.mat} set={(v) => set({ mat: v })} opts={MATS.map((m) => ({ v: m.id, label: m.name, sub: `sebar ×${f1(m.spread)}${m.hours ? ` · ${f1(m.hours)} jam` : ''}` }))} />
          <h3>Titik berdiri crane</h3>
          <Seg value={p.spot} set={(v) => set({ spot: v })} opts={SPOTS.map((s, i) => ({ v: i, label: s.name }))} />
          <h3>Ballast superlift</h3>
          <Seg value={p.cw} set={(v) => set({ cw: v })} opts={CW_OPTS.map((w) => ({ v: w, label: `${w.toLocaleString('id-ID')} t` }))} />
          <h3>
            Mulai angkat jam {hh(p.hour)}–{hh(p.hour + LIFT_HOURS)}
          </h3>
          <input type="range" min={8} max={16} step={0.5} value={p.hour} onChange={(e) => set({ hour: +e.target.value })} aria-label="Jam mulai angkat" />
          <PlanForecast />
        </div>
        <div>
          <PlanSketch />
          <ul className="checks">
            {checks.map((c) => (
              <li key={c.label} className={c.ok ? 'ok' : 'bad'}>
                <b>
                  {c.ok ? '✓' : '✗'} {c.label}
                </b>{' '}
                {c.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <button className={`big ${bad ? 'warnbtn' : 'ok'}`} onClick={() => signPlan(cr)}>
        {bad ? `Tanda tangani dengan ${bad} catatan merah (−${bad * 100} poin)` : 'Tanda tangani lift plan'}
      </button>
    </div>
  );
}

/** The forecast with the planned lift window marked. */
function PlanForecast() {
  const hours = Array.from({ length: 21 }, (_, i) => START_HOUR + i * 0.5);
  return (
    <div className="forecast" title="Prakiraan angin di ujung boom">
      {hours.map((h) => {
        const w = windAt(h);
        const win = h >= kl.plan.hour - 0.01 && h <= kl.plan.hour + LIFT_HOURS + 0.01;
        return <i key={h} style={{ height: `${Math.min(100, (w / 14) * 100)}%` }} className={`${w > LIFT_LIMIT ? 'bad' : ''} ${win ? 'now' : ''}`} />;
      })}
      <b style={{ bottom: `${(LIFT_LIMIT / 14) * 100}%` }} />
      <span>07</span>
      <span>12</span>
      <span>17</span>
    </div>
  );
}

export function KilangResult() {
  useUI((s) => s.tick);
  if (kl.phase !== 'selesai' || cr.failed) return null;
  const sc = score(cr);
  const dev = planDeviations();
  return (
    <div className="result" role="alertdialog">
      <h2>
        {'★'.repeat(sc.stars)}
        {'☆'.repeat(3 - sc.stars)} Reaktor R-101 berdiri di pondasi
      </h2>
      <p>
        Poin {sc.pts} · selesai jam {clockText()} · matras {MATS.find((x) => x.id === kl.mat)?.name.toLowerCase()} · tailing maks {f1(kl.maxTail)}° · alarm angin {kl.windEvents} · alarm stabilitas mundur {kl.backAlarms} · tabrakan {sc.coll}
      </p>
      <p>
        Lift plan vs aktual: RCL maks {Math.round(kl.maxPct * 100)}% · catatan merah saat tanda tangan {kl.plan.faults} · {dev.length ? `menyimpang: ${dev.join('; ')}` : 'dikerjakan sesuai rencana'}
      </p>
      <button className="big ok" onClick={resetAll}>
        Main lagi
      </button>
    </div>
  );
}
