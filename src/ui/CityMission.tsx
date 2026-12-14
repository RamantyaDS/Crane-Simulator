// Panels of the "Konvoi Latumenten" mission: the job's stage and distance, the convoy speed, the KRL countdown, the
// escort's radio, a skip for the drive, and the score when the span is done.
import { CITY_DATA } from '../sim/city';
import { cv, routeLength, score, skipDrive } from '../sim/convoy';
import { CITY, KILANG, PUSAT, SIO, chooseMap } from '../sim/map';
import { cr, resetAll, useUI } from '../store';

const STAGE: Record<string, string> = {
  konvoi: '1 · Konvoi ke lokasi',
  tiba: '2 · Outrigger di titik lift plan',
  setup: '3 · Pasang counterweight',
  angkat: '4 · Erection girder bentang rel',
  selesai: 'Selesai',
};
const fmt = (n: number, d = 1) => n.toFixed(d).replace('.', ',');

/** What to do next, by stage (the radio says why). */
function hint() {
  if (cr.failed) return 'Kecelakaan. Tekan Mulai ulang.';
  if (cv.phase === 'konvoi') {
    if (cr.engine === 'off') return 'Hidupkan mesin (tab Mesin), lepas rem parkir (P), Q untuk maju.';
    return 'Kamu yang menyetir: W gas, S rem, A/D setir. Di tikungan tekan 3 (setir semua roda) supaya buritan tidak menyapu mobil parkir. Ikuti mobil pilot.';
  }
  if (cv.phase === 'tiba') return 'Rem parkir (P), lalu tab Setup: outrigger penuh 16 × 16 m dan jack turun / auto-level.';
  if (cv.phase === 'setup') return 'Tab Setup: counterweight 360 t, dipasang dari truk pengawal.';
  if (cr.hookStowed && cv.phase === 'angkat') return 'Hook masih dilashing di kepala boom: lepas dulu (G, atau tab Setup → Kunci hook).';
  if (cv.phase === 'angkat') {
    const L = cr.loads[cr.target];
    const far = (x: number, z: number) => Math.hypot(cr.hook.x - x, cr.hook.z - z);
    if (cr.attached < 0) {
      const d = far(L.x, L.z);
      return d > 5 ? `Ikuti panah kuning: bawa hook ke ${L.def.name} (masih ${Math.round(d)} m), lalu turunkan. Rigger memasang sling otomatis.` : 'Hook sudah di atas girder: turunkan (F) sampai dekat, rigger memasang sling.';
    }
    if (L.state === 'rest') return 'Hoist naik pelan (R) sampai girder terangkat. Pantau RCL.';
    const d = far(L.def.dest.x, L.def.dest.z);
    const deg = Math.round((cr.angle * 180) / Math.PI);
    if (d > 4 && L.y < 13) return `Angkat girder lebih tinggi (R) sampai ±20 m (sekarang ${Math.round(L.y)} m) supaya lewat di atas kepala pier (10 m) saat swing dan saat boom diturunkan.`;
    if (d > 12 && deg < 52) return `Naikkan boom dulu (W) sampai ±57° (sekarang ${deg}°) supaya aman saat swing melewati pier.`;
    return d > 12 ? `Swing ke ${cv.swingDir < 0 ? 'KANAN (D)' : 'KIRI (A)'} menuju panah kuning di bentang rel (masih ${Math.round(d)} m), arah sebaliknya menabrak rumah. Awas jadwal KRL!` : d > 2.5 ? `Di atas bentang: turunkan boom pelan (S) ke ±40° sampai girder di atas panah (masih ${Math.round(d)} m).` : 'Di atas posisinya: turunkan pelan (F), rigger menuntun girder dengan tag line.';
  }
  return '';
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function CityMission() {
  useUI((s) => s.tick);
  const left = Math.max(0, routeLength() - cv.s);
  const kmh = Math.abs(cr.v) * 3.6;
  const placed = cr.loads.filter((l) => l.placed).length;
  const sc = score(cr);
  return (
    <section className="mission city">
      <header>
        <b>{STAGE[cv.phase]}</b>
        <span>{clock(cr.time - cv.start)}</span>
      </header>
      {cv.phase === 'konvoi' ? (
        <div className="mstats">
          <span>Sisa {left > 1000 ? `${fmt(left / 1000)} km` : `${Math.round(left)} m`}</span>
          <span className={kmh > 26 ? 'bad' : ''}>{Math.round(kmh)} / 25 km/jam</span>
          <span>Poin {sc.pts}</span>
        </div>
      ) : (
        <div className="mstats">
          <span>Girder {placed}/4</span>
          <span>CW {Math.round(cr.cw)} t</span>
          <span>Poin {sc.pts}</span>
        </div>
      )}
      <p className="hint">{hint()}</p>
      {cv.warnAt >= 0 && (
        <p className="krl">
          🚆 KRL lewat {cv.warnAt > 0.5 ? `±${Math.round(cv.warnAt)} detik lagi` : 'SEKARANG'}. Bebaskan ruang di atas rel!
        </p>
      )}
      <ul className="radio" aria-live="polite">
        {cv.radio.slice(-2).map((r, i) => (
          <li key={i}>
            <b>{r.from}:</b> {r.text}
          </li>
        ))}
      </ul>
      {cv.phase === 'konvoi' && (
        <button className="skip" onClick={() => skipDrive(cr)}>
          Lewati konvoi
        </button>
      )}
    </section>
  );
}

export function CityResult() {
  useUI((s) => s.tick);
  if (cv.phase !== 'selesai' || cr.failed) return null;
  const sc = score(cr);
  return (
    <div className="result" role="alertdialog">
      <h2>
        {'★'.repeat(sc.stars)}
        {'☆'.repeat(3 - sc.stars)} Bentang rel terpasang
      </h2>
      <p>
        Poin {sc.pts} · waktu {clock(cv.end - cv.start)} · tabrakan {sc.coll} · ngebut {cv.speeding} · keluar lajur {cv.offRoute} · busway {cv.busway} · lockout {cr.lockouts - cv.lock0}
      </p>
      <button className="big ok" onClick={resetAll}>
        Main lagi
      </button>
    </div>
  );
}

/** Job picker for the intro. */
export function MapPicker() {
  const job = CITY ? 'kota' : KILANG ? 'kilang' : PUSAT ? 'pusat' : SIO ? 'sio' : 'pabrik';
  const opt = (id: 'pabrik' | 'kota' | 'kilang' | 'pusat' | 'sio', title: string, note: string) => (
    <button className={job === id ? 'on' : ''} onClick={() => job !== id && chooseMap(id)}>
      <b>{title}</b>
      <span>{note}</span>
    </button>
  );
  return (
    <div className="models">
      {opt('pabrik', 'Proyek pabrik', 'Semua crane · area proyek bebas')}
      {opt('kota', 'Konvoi Jakarta · Flyover Latumenten', 'Zoomlion 4 000 t · jalan asli OSM · dikawal · girder di atas rel KRL')}
      {opt('kilang', 'Misi Kilang · reaktor 3 000 t', 'SANY boom ganda · matras · rakit boom · tandem upending · angin · superlift')}
      {opt('sio', 'Ujian SIO operator (latihan)', 'P2H keliling unit · 12 soal teori K3 · praktik beban uji lewat gerbang · sertifikat latihan')}
      {opt('pusat', 'Jakarta Pusat · bebas jalan', 'Zoomlion · Sudirman–Thamrin–Semanggi · lalu lintas · 5 proyek: chiller atap, tower crane, JPO, girder, evakuasi kontainer')}
    </div>
  );
}

export const cityRouteText = () => (CITY_DATA ? CITY_DATA.routeNames.map((n) => n.replace('Jalan ', 'Jl. ')).join(' → ') : '');
