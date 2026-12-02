import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { createWebNimiAppSession, type NimiRemoteAppConfig } from '@nimiplatform/kit/auth/app/web';
import { NimiAppSessionProvider, NimiAppAccessGate } from '@nimiplatform/kit/auth/app';
import { NimiThemeProvider, TooltipProvider, NimiToaster } from '@nimiplatform/kit/ui';
import { AppNavigationProvider } from './shell/routes/app-navigation.js';
import { AuthenticatedShell } from './shell/authenticated-shell.js';
import { language } from './odd-bureau/i18n.js';
import './styles.css';
import './web.css';

declare const __NIMI_APP_WEB_CONFIG__: NimiRemoteAppConfig;
const session = createWebNimiAppSession(__NIMI_APP_WEB_CONFIG__);
const element = document.getElementById('root')!;
element.classList.add('nimi-workbench-host', 'nimi-ui-module--lab');
document.body.classList.add('nimi-ui-module--lab');
const preferredDark = window.matchMedia('(prefers-color-scheme: dark)');
function observeScheme(notify: () => void) {
  preferredDark.addEventListener('change', notify);
  return () => preferredDark.removeEventListener('change', notify);
}
function WebApp() {
  const dark = useSyncExternalStore(observeScheme, () => preferredDark.matches);
  return (
    <NimiThemeProvider scheme={dark ? 'dark' : 'light'} accentPack="nimi-accent">
      <TooltipProvider>
        <NimiAppSessionProvider session={session}>
          <div className="odd-web-shell">
            <NimiAppAccessGate
              retainWebView
              externalAccountControl
              title={language === 'zh' ? '奇物局' : 'Odd Bureau'}
              language={language}
              webApp={{
                iconUrl: new URL('../assets/app-icon.png', import.meta.url).href,
                description: language === 'zh'
                  ? '从一张桌面照片开案，盘问会说话的物件，把证词连成推理。'
                  : 'Open a case from a photo, question the objects and piece together their clues.',
                introductionUrl: '/apps/odd-bureau',
              }}
            >
              {view => <AppNavigationProvider key={view.viewKey}><AuthenticatedShell /></AppNavigationProvider>}
            </NimiAppAccessGate>
          </div>
        </NimiAppSessionProvider>
        <NimiToaster />
      </TooltipProvider>
    </NimiThemeProvider>
  );
}

const root = createRoot(element);
void session.start();
root.render(<WebApp />);
if (import.meta.hot) import.meta.hot.dispose(() => { session.dispose(); root.unmount(); });
