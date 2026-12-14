// The SIO practice exam's screens: intro, the P2H walk-around (mark each point good or defective, then the verdict),
// twelve theory questions, the practical course card, and the result with a printable practice certificate.
import { useState } from 'react';
import { COURSE, P2H_ITEMS, QUIZ, p2hScore, praktikScore, quizScore, sio, startPraktik, total } from '../sim/sio';
import { cr, useUI } from '../store';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="sio-overlay" role="dialog" aria-label="Ujian SIO">
      <div className="sio-card">{children}</div>
    </div>
  );
}

function Intro({ next }: { next: () => void }) {
  return (
    <Shell>
      <h2>Ujian SIO operator crane · latihan</h2>
      <p>
        Simulasi tiga bagian seperti ujian operator: <b>P2H</b> (pemeriksaan sebelum operasi), <b>teori K3</b>, dan <b>praktik</b> memindahkan beban uji. Nilai lulus 70.
      </p>
      <p className="dim">
        Ini latihan, bukan ujian resmi. SIO asli diterbitkan Kemnaker setelah pelatihan dan uji oleh lembaga yang ditunjuk (Permenaker No. 8 Tahun 2020 tentang K3 Pesawat Angkat dan Pesawat Angkut).
      </p>
      <label className="sio-name">
        Nama peserta
        <input value={sio.name} maxLength={40} onChange={(e) => ((sio.name = e.target.value), useUI.getState().bump())} placeholder="Nama di sertifikat" />
      </label>
      <button className="big ok" onClick={next}>
        Mulai P2H
      </button>
    </Shell>
  );
}

function P2H({ next }: { next: () => void }) {
  const [, bump] = useState(0);
  const all = P2H_ITEMS.every((p) => sio.marks.has(p.id));
  return (
    <Shell>
      <h2>1 · P2H keliling unit</h2>
      <p className="dim">Baca kondisi yang terlihat di tiap titik, tandai Baik atau Rusak. Lalu putuskan: unit laik dioperasikan?</p>
      <ul className="p2h">
        {P2H_ITEMS.map((p) => {
          const seen = sio.defects.has(p.id) ? p.bad : p.ok;
          const m = sio.marks.get(p.id);
          return (
            <li key={p.id}>
              <div>
                <b>{p.area}</b>
                <small>{seen}</small>
              </div>
              <span>
                <button className={m === false ? 'on' : ''} onClick={() => (sio.marks.set(p.id, false), bump((n) => n + 1))}>
                  Baik
                </button>
                <button className={m === true ? 'on bad' : ''} onClick={() => (sio.marks.set(p.id, true), bump((n) => n + 1))}>
                  Rusak
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="row">
        <button className={sio.fit === true ? 'on' : ''} onClick={() => ((sio.fit = true), bump((n) => n + 1))}>
          Laik operasi
        </button>
        <button className={sio.fit === false ? 'on bad' : ''} onClick={() => ((sio.fit = false), bump((n) => n + 1))}>
          Tidak laik, lapor mekanik
        </button>
      </div>
      <button className="big ok" disabled={!all || sio.fit === null} onClick={next}>
        {all && sio.fit !== null ? 'Lanjut ke teori' : 'Tandai semua titik dan putuskan dulu'}
      </button>
    </Shell>
  );
}

function Teori({ next }: { next: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const q = QUIZ[i];
  return (
    <Shell>
      <h2>
        2 · Teori K3 ({i + 1}/{QUIZ.length})
      </h2>
      <p className="sio-q">{q.q}</p>
      <div className="sio-opts">
        {q.a.map((a, k) => (
          <button
            key={k}
            className={picked === null ? '' : k === q.ok ? 'on' : k === picked ? 'on bad' : ''}
            disabled={picked !== null}
            onClick={() => {
              setPicked(k);
              sio.answers[i] = k;
            }}
          >
            {a}
          </button>
        ))}
      </div>
      {picked !== null && <p className="dim">{q.why}</p>}
      {picked !== null && (
        <button
          className="big ok"
          onClick={() => {
            if (i + 1 < QUIZ.length) {
              setI(i + 1);
              setPicked(null);
            } else next();
          }}
        >
          {i + 1 < QUIZ.length ? 'Soal berikutnya' : 'Ke ujian praktik'}
        </button>
      )}
    </Shell>
  );
}

/** The practice certificate drawn on a canvas, saved as a PNG. */
function certificate(name: string, score: number, parts: [number, number, number]) {
  const c = document.createElement('canvas');
  c.width = 1400;
  c.height = 990;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbf8f0';
  g.fillRect(0, 0, 1400, 990);
  g.strokeStyle = '#1f4e79';
  g.lineWidth = 14;
  g.strokeRect(30, 30, 1340, 930);
  g.lineWidth = 3;
  g.strokeRect(54, 54, 1292, 882);
  g.textAlign = 'center';
  g.fillStyle = '#1f4e79';
  g.font = 'bold 64px Georgia';
  g.fillText('SERTIFIKAT LATIHAN', 700, 190);
  g.font = '30px Georgia';
  g.fillStyle = '#333';
  g.fillText('Simulasi Ujian Operator Crane (SIO) · Crane Simulator', 700, 250);
  g.font = 'italic 34px Georgia';
  g.fillText('diberikan kepada', 700, 350);
  g.font = 'bold 72px Georgia';
  g.fillStyle = '#111';
  g.fillText(name || 'Peserta', 700, 450);
  g.font = '32px Georgia';
  g.fillStyle = '#333';
  g.fillText(`Nilai akhir ${score} · P2H ${parts[0]} · Teori ${parts[1]} · Praktik ${parts[2]}`, 700, 540);
  g.fillText(score >= 70 ? 'LULUS simulasi' : 'Belum lulus simulasi, coba lagi', 700, 600);
  g.font = '24px Georgia';
  g.fillStyle = '#777';
  g.fillText(new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }), 700, 690);
  g.fillText('Sertifikat ini hanya bukti latihan di simulator, BUKAN SIO resmi Kemnaker.', 700, 870);
  return c.toDataURL('image/png');
}

function Hasil() {
  const p = p2hScore();
  const q = quizScore();
  const k = praktikScore(cr);
  const t = total(cr);
  const [url, setUrl] = useState('');
  return (
    <Shell>
      <h2>{t >= 70 ? 'Lulus simulasi' : 'Belum lulus'} · nilai {t}</h2>
      <ul className="sio-res">
        <li>
          P2H <b>{p}</b> (bobot 30 %) · cacat yang ada: {[...sio.defects].map((id) => P2H_ITEMS.find((x) => x.id === id)!.area).join(', ')}
        </li>
        <li>
          Teori <b>{q}</b> (bobot 30 %) · benar {QUIZ.filter((x, i) => sio.answers[i] === x.ok).length}/{QUIZ.length}
        </li>
        <li>
          Praktik <b>{k}</b> (bobot 40 %) · gerbang meleset {sio.missed} · ayunan maks {sio.maxSway.toFixed(1)}° · {Math.round(sio.tPrak)} detik
        </li>
      </ul>
      {!url ? (
        <button className="big ok" onClick={() => setUrl(certificate(sio.name, t, [p, q, k]))}>
          Buat sertifikat latihan
        </button>
      ) : (
        <>
          <img src={url} alt="Sertifikat latihan" className="sio-cert" />
          <a className="big ok" href={url} download={`sertifikat-sio-${(sio.name || 'peserta').replace(/\s+/g, '-')}.png`}>
            Simpan gambar
          </a>
        </>
      )}
      <button className="big" onClick={() => location.reload()}>
        Ulangi ujian
      </button>
    </Shell>
  );
}

export function SioPanel() {
  useUI((s) => s.tick);
  const bump = useUI((s) => s.bump);
  const go = (stage: typeof sio.stage) => {
    sio.stage = stage;
    bump();
  };
  if (sio.stage === 'intro') return <Intro next={() => go('p2h')} />;
  if (sio.stage === 'p2h') return <P2H next={() => go('teori')} />;
  if (sio.stage === 'teori')
    return (
      <Teori
        next={() => {
          startPraktik(cr);
          bump();
        }}
      />
    );
  if (sio.stage === 'hasil') return <Hasil />;
  return (
    <section className="mission city">
      <header>
        <b>3 · Ujian praktik</b>
        <span>{Math.round(cr.time - sio.t0)} detik</span>
      </header>
      <p className="hint">
        Outrigger penuh, pilih sling 4 kaki, angkat beban uji di pad A. Lewati gerbang {Math.min(sio.gate + 1, COURSE.gates.length)}/{COURSE.gates.length} di antara tiang dan di bawah palang (5 m),
        lalu letakkan di kotak B. Gerak halus: ayunan beban dinilai.
      </p>
      <div className="mstats">
        <span>Gerbang {sio.gate}/{COURSE.gates.length}</span>
        <span className={sio.missed ? 'bad' : ''}>Meleset {sio.missed}</span>
        <span className={sio.maxSway > 6 ? 'bad' : ''}>Ayunan maks {sio.maxSway.toFixed(1)}°</span>
      </div>
    </section>
  );
}
