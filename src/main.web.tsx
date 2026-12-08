import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { NimiThemeProvider, TooltipProvider, NimiToaster } from '@nimiplatform/kit/ui';
import { AppNavigationProvider } from './shell/routes/app-navigation.js';
import { AuthenticatedShell } from './shell/authenticated-shell.js';
import { NimiShellProvider, useNimiShell } from './shell/shell-context.js';
import './styles.css';
import './web.css';

const element = document.getElementById('root')!;
const preferredDark = window.matchMedia('(prefers-color-scheme: dark)');
function observeScheme(notify: () => void) {
  preferredDark.addEventListener('change', notify);
  return () => preferredDark.removeEventListener('change', notify);
}

function WebWorkspace() {
  const { snapshot } = useNimiShell();
  const viewKey = snapshot.webView?.viewKey
    ?? (snapshot.identity.status === 'signed-in' ? snapshot.identity.viewKey : 'guest');
  return (
    <div className="odd-web-shell">
      <AppNavigationProvider key={viewKey}>
        <AuthenticatedShell />
      </AppNavigationProvider>
    </div>
  );
}

function WebApp() {
  const dark = useSyncExternalStore(observeScheme, () => preferredDark.matches);
  return (
    <NimiThemeProvider scheme={dark ? 'dark' : 'light'}>
      <TooltipProvider>
        <NimiShellProvider>
          <WebWorkspace />
        </NimiShellProvider>
        <NimiToaster />
      </TooltipProvider>
    </NimiThemeProvider>
  );
}

const root = createRoot(element);
root.render(<WebApp />);
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    root.unmount();
  });
}
