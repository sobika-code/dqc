import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { applyTheme, getSavedPalette, getSavedMode } from './lib/theme';

// Apply saved theme configurations before render
applyTheme(getSavedPalette(), getSavedMode());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
