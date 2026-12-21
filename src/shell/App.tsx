import { NimiToaster } from '@nimiplatform/kit/ui';
import { NimiAppChrome } from '@nimiplatform/kit/ui/app-chrome';
import appPackage from '../../package.json';
import { displayName, language } from '../odd-bureau/i18n.js';
import { AppNavigationProvider, useAppNavigation } from './routes/app-navigation.js';
import { AuthenticatedShell } from './authenticated-shell.js';
import { NimiShellProvider, useNimiShell } from './shell-context.js';

export function App() {
  return (
    <NimiShellProvider>
      <DesktopWorkspace />
    </NimiShellProvider>
  );
}

function DesktopWorkspace() {
  const { viewKey } = useNimiShell();
  const workspaceKey = viewKey ?? 'guest';
  return (
    <AppNavigationProvider key={workspaceKey}>
      <AppFrame />
    </AppNavigationProvider>
  );
}

function AppFrame() {
  const owner = useAppNavigation();
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <NimiAppChrome
        metadata={{
          name: displayName,
          version: appPackage.version,
          license: 'license' in appPackage && typeof appPackage.license === 'string' ? appPackage.license : undefined,
        }}
        locale={language}
        navigation={owner.navigation}
        navigationEnabled={owner.ready}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AuthenticatedShell />
      </div>
      <NimiToaster />
    </div>
  );
}
