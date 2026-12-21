import { useEffect, useRef } from 'react';
import { AmbientBackground } from '@nimiplatform/kit/ui';
import { Playground } from '../odd-bureau/Playground.js';
import { useAppNavigation } from './routes/app-navigation.js';
import { useNimiShell } from './shell-context.js';

// Navigation follows view ownership (`viewKey`), not live connection churn (`scope`):
// a transient disconnect (`retained: true`) keeps the current route intact, while
// sign-out, revocation, or switching authorized views resets navigation cleanly.
export function AuthenticatedShell() {
  const { viewKey } = useNimiShell();
  const { navigation, setReady } = useAppNavigation();
  const ownerViewKey = useRef<string | null>(viewKey);
  const hasWorkspace = viewKey !== null;

  useEffect(() => {
    if (ownerViewKey.current !== null && ownerViewKey.current !== viewKey) {
      navigation.reset({ id: 'home' });
    }
    ownerViewKey.current = viewKey;
    setReady(hasWorkspace);
  }, [viewKey, hasWorkspace, navigation, setReady]);

  useEffect(() => () => setReady(false), [setReady]);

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
