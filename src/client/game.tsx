import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startFitText } from './lib/fitText';
import { App } from './components/App';

const root = document.getElementById('root');
if (root) {
  startFitText();
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
