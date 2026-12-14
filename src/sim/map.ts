// Which job the crane is on: the factory site (default), the "Konvoi Latumenten" mission in Jakarta (?misi=kota) or
// the SANY's refinery critical lift (?misi=kilang). Chosen by the URL only, so the Traknus World (same origin, shares
// localStorage) always gets the factory site.
const misi = (() => {
  try {
    return new URLSearchParams(location.search).get('misi');
  } catch {
    return null;
  }
})();
export const CITY = misi === 'kota';
export const KILANG = misi === 'kilang';
/** Central Jakarta free roam with the order board of five jobs (the Zoomlion). */
export const PUSAT = misi === 'pusat';
/** The SIO operator practice exam (P2H, theory, practical course) on the factory yard. */
export const SIO = misi === 'sio';

/** Switch job: the page reloads on the other one (the run restarts). */
export function chooseMap(job: 'pabrik' | 'kota' | 'kilang' | 'pusat' | 'sio') {
  const u = new URL(location.href);
  if (job === 'pabrik') u.searchParams.delete('misi');
  else u.searchParams.set('misi', job);
  location.href = u.toString();
}
