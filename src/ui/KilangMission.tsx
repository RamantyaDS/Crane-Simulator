// Panels of "Misi Kilang": the stage, the clock and the wind forecast, the mat choice, the ground pressure, the tailing
// rope's lean, the superlift tray and the stability margin, the radio, and the score when the reactor stands.
import { prefs } from '../input';
import { radius, stabilityMargin } from '../sim/crane';
import { KSPOT, LIFT_LIMIT, MATS, PLAN_CW, RAISE_DEG, RAISE_LIMIT, START_HOUR, TAIL_FAIL, TAIL_WARN, chooseMat, clockText, groundCheck, kl, score, skipCrew, toggleTray, waitWind, windAt } from '../sim/kilang';
import { cr, resetAll, useUI } from '../store';

const STAGE: Record<string, string> = {
  matras: '1 · Pilih matras',
  pasang: '1 · Kru memasang matras',
  rakit: '2 · Rakit boom ganda 96 m',
  naik: '2 · Naikkan boom',
  jalan: '3 · Jalan ke titik angkat',
  angkat: '4 · Tandem upending & set reaktor',
  selesai: 'Selesai',
};
const f1 = (n: number) => n.toFixed(1).replace('.', ',');
const t = (kg: number) => Math.round(kg / 1000).toLocaleString('id-ID');

function hint() {
  if (cr.failed) return 'Kecelakaan. Tekan Mulai ulang.';
  const L = cr.loads[0];
  const up = L.up ?? 1;
  const deg = Math.round((cr.angle * 180) / Math.PI);
  switch (kl.phase) {
    case 'matras':
      return 'Bandingkan tekanan: crawler + boom + superlift + reaktor ±1 600 kPa di ujung track saat angkat penuh. Tanah urug kuat 300 kPa. Matras menyebar beban.';
    case 'pasang':
      return 'Kru memasang matras. Tunggu, atau lewati (jam ikut maju).';
    case 'rakit':
      return 'Kru merakit seksi lattice boom ganda di atas cribbing. Tunggu, atau lewati (±3 jam).';
    case 'naik':
      if (cr.engine === 'off') return 'Hidupkan mesin (I), lalu Tab ke mode crane.';
      return cr.wind > RAISE_LIMIT ? `Angin ${f1(cr.wind)} m/s, batas menaikkan boom ${RAISE_LIMIT} m/s: tunggu reda (tombol Tunggu angin).` : `Mode crane, tahan W: naikkan boom sampai ${RAISE_DEG}° (sekarang ${deg}°). Pantau margin stabilitas.`;
    case 'jalan': {
      const d = Math.hypot(cr.x - KSPOT.x, cr.z - KSPOT.z);
      if (cr.hook.y < 3) return 'Hoist hook block dari tanah dulu (R, mode crane), lalu Tab ke mode jalan.';
      return `Mode jalan: crawler pelan di atas matras ke lingkaran LIFT PLAN (${Math.round(d)} m lagi). A/D memutar di tempat, Q maju. Jangan keluar dari matras.`;
    }
    case 'angkat': {
      if (cr.cw < PLAN_CW && cr.cwTarget === cr.cw) return `Tab Setup: ballast superlift ${t(PLAN_CW * 1000)} t sesuai lift plan (boom harus lurus di depan: swing dulu).`;
      if (cr.cwTarget !== cr.cw) return 'Counterweight superlift sedang dimuat…';
      if (cr.attached < 0 && !L.placed) return `Swing ke reaktor (timur), radius ±21 m, hook di atas trunnion atas lalu turunkan (F): rigger memasang lifting beam otomatis.`;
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
      <ul className="radio" aria-live="polite">
        {kl.radio.slice(-2).map((r, i) => (
          <li key={i}>
            <b>{r.from}:</b> {r.text}
          </li>
        ))}
      </ul>
      {kl.phase === 'matras' && (
        <div className="matpick">
          {MATS.map((mm) => (
            <button key={mm.id} onClick={() => chooseMat(cr, mm.id)}>
              <b>{mm.name}</b>
              <span>
                {mm.note} · tanah menerima ±{Math.round(1600 / mm.spread)} kPa saat angkat penuh{mm.hours ? ` · ${f1(mm.hours)} jam` : ''}
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="mbtns">
        {(kl.phase === 'pasang' || kl.phase === 'rakit') && (
          <button className="skip" onClick={() => skipCrew(cr)}>
            Lewati (jam maju)
          </button>
        )}
        {(kl.phase === 'naik' || kl.phase === 'jalan' || kl.phase === 'angkat') && !busy && (
          <button className="skip" onClick={() => waitWind(cr)}>
            Tunggu angin reda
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
    </section>
  );
}

export function KilangResult() {
  useUI((s) => s.tick);
  if (kl.phase !== 'selesai' || cr.failed) return null;
  const sc = score(cr);
  return (
    <div className="result" role="alertdialog">
      <h2>
        {'★'.repeat(sc.stars)}
        {'☆'.repeat(3 - sc.stars)} Reaktor R-101 berdiri di pondasi
      </h2>
      <p>
        Poin {sc.pts} · selesai jam {clockText()} · matras {MATS.find((x) => x.id === kl.mat)?.name.toLowerCase()} · tailing maks {f1(kl.maxTail)}° · alarm angin {kl.windEvents} · alarm stabilitas mundur {kl.backAlarms} · tabrakan {sc.coll}
      </p>
      <button className="big ok" onClick={resetAll}>
        Main lagi
      </button>
    </div>
  );
}
