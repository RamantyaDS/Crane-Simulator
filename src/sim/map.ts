// Which job the crane is on: the factory site (default) or the "Konvoi Latumenten" mission in Jakarta (?misi=kota).
// Chosen by the URL only, so the Traknus World (same origin, shares localStorage) always gets the factory site.
export const CITY = (() => {
  try {
    return new URLSearchParams(location.search).get('misi') === 'kota';
  } catch {
    return false;
  }
})();

/** Switch job: the page reloads on the other one (the run restarts). */
export function chooseMap(city: boolean) {
  const u = new URL(location.href);
  if (city) u.searchParams.set('misi', 'kota');
  else u.searchParams.delete('misi');
  location.href = u.toString();
}
