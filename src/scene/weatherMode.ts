// Weather of the session (chosen in Tampilan, saved, applied by reloading the page like the night switch).
export type Weather = 'cerah' | 'hujan' | 'berangin';
const KEY = 'crane-weather';
function read(): Weather {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'hujan' || v === 'berangin' ? v : 'cerah';
  } catch {
    return 'cerah';
  }
}
export const WEATHER = read();
export function setWeather(w: Weather) {
  try {
    localStorage.setItem(KEY, w);
  } catch {
    /* private mode */
  }
  location.reload();
}
