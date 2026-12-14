// Central Jakarta's order board and minimap: the five jobs with distance, pay and stars; the taken job's brief and
// progress; a north-up map of the roads round the crane with the GPS line to the job.
import { useEffect, useRef, useState } from 'react';
import { JOBS, PUSAT_DATA } from '../sim/pusat';
import { activeJob, career, inZone, job, takeJob } from '../sim/jobs';
import { routeTo } from '../sim/traffic';
import { cr, useUI } from '../store';

const dist = (x: number, z: number) => Math.hypot(cr.x - x, cr.z - z);
const km = (m: number) => (m > 950 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`);

export function PusatMission() {
  useUI((s) => s.tick);
  const [, bump] = useState(0);
  const j = activeJob();
  const placed = j ? j.loads.filter((d) => cr.loads.find((L) => L.def.id === d.id)?.placed).length : 0;
  return (
    <section className="mission city pusat">
      <header>
        <b>{j ? j.name : 'Order masuk'}</b>
        <span>Kas Rp {career.cash.toLocaleString('id-ID')} jt</span>
      </header>
      {!j && (
        <ul className="jobs">
          {JOBS.map((x) => (
            <li key={x.id}>
              <div>
                <b>{x.name}</b>
                <small>
                  {x.road} · {km(dist(x.zone.x, x.zone.z))} · Rp {x.pay} jt {career.stars[x.id] ? `· ${'★'.repeat(career.stars[x.id])}` : ''}
                  {job.done.has(x.id) ? ' · selesai' : ''}
                </small>
              </div>
              <button
                onClick={() => {
                  takeJob(cr, x.id);
                  bump((n) => n + 1);
                }}
              >
                Ambil
              </button>
            </li>
          ))}
        </ul>
      )}
      {j && (
        <>
          <p className="hint">{j.brief}</p>
          <ol className="steps">
            <li className={job.arrived ? 'done' : 'now'}>Ke lokasi: {j.road} {job.arrived ? '✓' : `(${km(dist(j.zone.x, j.zone.z))})`}</li>
            <li className={!job.arrived ? '' : cr.cw > 0 && !cr.onTyres ? 'done' : 'now'}>Outrigger penuh + counterweight {inZone(cr, j) ? '' : '(di lokasi)'}</li>
            <li className={placed === j.loads.length ? 'done' : job.arrived ? 'now' : ''}>
              Angkat {placed}/{j.loads.length}: {j.loads.find((d) => !cr.loads.find((L) => L.def.id === d.id)?.placed)?.name ?? 'selesai'}
            </li>
          </ol>
          <div className="mbtns">
            <button
              className="skip"
              onClick={() => {
                job.active = '';
                bump((n) => n + 1);
              }}
            >
              Batalkan order
            </button>
          </div>
        </>
      )}
      {job.last && !j && (
        <p className="hint">
          Terakhir: {JOBS.find((x) => x.id === job.last!.id)?.name} {'★'.repeat(job.last.stars)} · Rp {job.last.pay} jt · {Math.round(job.last.secs / 60)} menit · tabrakan {job.last.coll} · aba-aba diabaikan {job.last.ign}
        </p>
      )}
      <MiniMap />
    </section>
  );
}

const MAIN = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'busway']);

/** North-up map 1 px = 4 m round the crane: main roads, the GPS line to the job, the jobs, the crane. */
function MiniMap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const route = useRef<{ t: number; id: string; pts: [number, number][] }>({ t: -99, id: '', pts: [] });
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const main = PUSAT_DATA ? PUSAT_DATA.roads.filter((r) => MAIN.has(r.k) || r.k === 'residential') : [];
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 100) return; // ten times a second is plenty
      last = now;
      const cv = ref.current;
      if (!cv || !PUSAT_DATA) return;
      const g = cv.getContext('2d')!;
      const W = cv.width;
      const H = cv.height;
      const S = 1 / 4;
      const X = (x: number) => W / 2 + (x - cr.x) * S;
      const Z = (z: number) => H / 2 + (z - cr.z) * S;
      g.fillStyle = '#1b2026';
      g.fillRect(0, 0, W, H);
      g.lineCap = 'round';
      for (const r of main) {
        const near = r.p.some(([x, z]) => Math.abs(x - cr.x) < 520 && Math.abs(z - cr.z) < 520);
        if (!near) continue;
        g.strokeStyle = MAIN.has(r.k) ? (r.b ? '#8f9aa3' : '#c9cfd4') : '#4a535c';
        g.lineWidth = Math.max(1, r.w * S);
        g.beginPath();
        r.p.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
        g.stroke();
      }
      const j = activeJob();
      if (j) {
        const now = performance.now() / 1000;
        if (route.current.id !== j.id || now - route.current.t > 3) route.current = { t: now, id: j.id, pts: routeTo(cr.x, cr.z, j.zone.x, j.zone.z) };
        g.strokeStyle = '#ffb21a';
        g.lineWidth = 3;
        g.beginPath();
        route.current.pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
        g.stroke();
      }
      for (const x of JOBS) {
        const done = job.done.has(x.id);
        let px = X(x.zone.x);
        let pz = Z(x.zone.z);
        // off the map: a pip on the edge pointing at it
        px = Math.max(6, Math.min(W - 6, px));
        pz = Math.max(6, Math.min(H - 6, pz));
        g.fillStyle = x.id === job.active ? '#ffb21a' : done ? '#2fd27a' : '#e8eaec';
        g.beginPath();
        g.arc(px, pz, x.id === job.active ? 6 : 4, 0, Math.PI * 2);
        g.fill();
      }
      // the crane: an arrow along its heading
      g.save();
      g.translate(W / 2, H / 2);
      g.rotate(-cr.heading + Math.PI);
      g.fillStyle = '#9bd12a';
      g.beginPath();
      g.moveTo(0, -9);
      g.lineTo(6, 7);
      g.lineTo(-6, 7);
      g.closePath();
      g.fill();
      g.restore();
      g.fillStyle = '#e8eaec';
      g.font = '11px sans-serif';
      g.fillText('U', W / 2 - 4, 12);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="minimap" width={220} height={160} aria-label="Peta mini" />;
}
