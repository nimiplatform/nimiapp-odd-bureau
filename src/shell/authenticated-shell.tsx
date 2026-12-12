import { useEffect } from 'react';
import { AmbientBackground } from '@nimiplatform/kit/ui';
import { Playground } from '../odd-bureau/Playground.js';
import { useAppNavigation } from './routes/app-navigation.js';
import { useNimiShell } from './shell-context.js';

// The ready subtree declares availability; its teardown fences App navigation.
export function AuthenticatedShell() {
  const { snapshot, scope } = useNimiShell();
  const { setReady } = useAppNavigation();
  useEffect(() => {
    setReady(Boolean(scope || snapshot.webView));
    return () => setReady(false);
  }, [scope, snapshot.webView, setReady]);
  return (
    <AmbientBackground
      variant="mesh"
      className="app-shell"
      data-testid="nimi-app-shell"
    >
      <Playground />
    </AmbientBackground>
  );
}
