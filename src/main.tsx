import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Kaatui } from './components/Kaatui';
import { loadData } from './lib/db';
import { startAutoSync } from './lib/sync';
import { startTabs } from './lib/tabs';
import { startTilt } from './lib/tilt';
import './styles.css';

startTilt();
void loadData().then(() => (startTabs(), startAutoSync()));
createRoot(document.getElementById('root')!).render(
  <Kaatui where="sovellus">
    <App />
  </Kaatui>,
);
