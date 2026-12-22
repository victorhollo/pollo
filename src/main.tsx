import { createRoot } from 'react-dom/client';
import { App } from './App';
import { loadData } from './lib/db';
import { startAutoSync } from './lib/sync';
import { startTilt } from './lib/tilt';
import './styles.css';

startTilt();
void loadData().then(startAutoSync);
createRoot(document.getElementById('root')!).render(<App />);
