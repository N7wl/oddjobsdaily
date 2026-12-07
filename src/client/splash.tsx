import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startFitText } from './lib/fitText';
import { Splash } from './components/Splash';

const root = document.getElementById('root');
if (root) {
  startFitText();
  createRoot(root).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
