import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Kaatui } from './components/Kaatui';
import { loadData } from './lib/db';
import { korjaaVanhat } from './lib/aakkosetVanhat';
import { startAutoSync, syncState } from './lib/sync';
import { startTabs } from './lib/tabs';
import { startTilt } from './lib/tilt';
import { startLiike } from './lib/liike';
import './styles.css';

startTilt();
startLiike();
void loadData().then(() => (startTabs(), startAutoSync(), syncState.get().on || void korjaaVanhat()));
createRoot(document.getElementById('root')!).render(
  <Kaatui where="sovellus">
    <App />
  </Kaatui>,
);
