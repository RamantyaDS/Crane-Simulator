import { createRoot } from 'react-dom/client';
import { CITY, PUSAT, SIO } from './sim/map';
import './ui/styles.css';

// the city mission's data goes into the site tables before the crane (and everything reading them) is created
async function boot() {
  const msg = document.getElementById('boot-msg');
  if (CITY) {
    if (msg) msg.textContent = 'Memuat peta Jakarta (OpenStreetMap)…';
    await (await import('./sim/city')).loadCity();
  }
  if (SIO) (await import('./sim/sio')).applySio();
  if (PUSAT) {
    if (msg) msg.textContent = 'Memuat peta Jakarta Pusat (OpenStreetMap)…';
    await (await import('./sim/pusat')).loadPusat();
  }
  if (msg) msg.textContent = 'Menyiapkan crane…';
  const { App } = await import('./ui/App');
  createRoot(document.getElementById('root')!).render(<App />);
}
void boot();
