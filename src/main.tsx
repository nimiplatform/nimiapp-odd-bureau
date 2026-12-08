import React from 'react';
import { createRoot } from 'react-dom/client';
import { NimiThemeProvider, TooltipProvider } from '@nimiplatform/kit/ui';
import { App } from './shell/App.js';
import './styles.css';

const rendererRoot = document.getElementById('root') as HTMLElement;
const reactRoot = createRoot(rendererRoot);
reactRoot.render(
  <React.StrictMode>
    <NimiThemeProvider>
      <TooltipProvider>
        <App />
      </TooltipProvider>
    </NimiThemeProvider>
  </React.StrictMode>,
);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    reactRoot.unmount();
  });
}
