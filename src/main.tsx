import { createRoot } from 'react-dom/client';
import { App } from './App';
import { loadData } from './lib/db';
import './styles.css';

void loadData();
createRoot(document.getElementById('root')!).render(<App />);
