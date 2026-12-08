import { createRoot } from 'react-dom/client';
import { CITY } from './sim/map';
import './ui/styles.css';

// the city mission's data goes into the site tables before the crane (and everything reading them) is created
async function boot() {
  if (CITY) await (await import('./sim/city')).loadCity();
  const { App } = await import('./ui/App');
  createRoot(document.getElementById('root')!).render(<App />);
}
void boot();
