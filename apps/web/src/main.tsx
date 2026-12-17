import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { setAutoComplete } from '@life-os/core';
import { App } from './App';
import './styles/index.css';

// Sessions that have ended count as done unless called off.
setAutoComplete(() => new Date());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
