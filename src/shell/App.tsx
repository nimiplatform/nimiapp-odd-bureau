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
      <AppNavigationProvider>
        <AppFrame />
      </AppNavigationProvider>
    </NimiShellProvider>
  );
}

function AppFrame() {
  const owner = useAppNavigation();
  const { shell } = useNimiShell();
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
        commands={[
          {
            id: 'app.nimi-account',
            label: language === 'zh' ? 'Nimi 账号' : 'Nimi account',
            menu: 'file',
            state: () => ({ visible: true, enabled: Boolean(shell?.session) }),
            execute: async () => {
              const account = shell?.session?.account;
              if (account?.kind === 'home-managed') {
                await account.openAccountOwner();
              } else if (account?.kind === 'app-session') {
                await account.signIn();
              }
            },
          },
        ]}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AuthenticatedShell />
      </div>
      <NimiToaster />
    </div>
  );
}
