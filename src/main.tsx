import { createRoot } from 'react-dom/client';
import { App } from './App';
import { loadData } from './lib/db';
import { startAutoSync } from './lib/sync';
import './styles.css';

void loadData().then(startAutoSync);
createRoot(document.getElementById('root')!).render(<App />);
