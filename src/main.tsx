import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { seedIfEmpty } from '@/src/shared/lib/seedData';
import { applyTheme, getSavedPalette, getSavedMode } from '@/src/shared/lib/theme';

// Seed demo data on first run (no-op if already seeded or user has data)
seedIfEmpty();

// Apply saved theme configurations before render
applyTheme(getSavedPalette(), getSavedMode());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
