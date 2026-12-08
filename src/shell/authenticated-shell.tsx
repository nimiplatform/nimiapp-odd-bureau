import { useEffect } from 'react';
import { AmbientBackground } from '@nimiplatform/kit/ui';
import { t } from '../odd-bureau/i18n.js';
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
      {snapshot.webView && !snapshot.webView.scope && (
        <div role="status" className="bureau-reconnecting">
          {t("主电脑连接已中断。可以继续编辑，重连后再提交。")}
        </div>
      )}
      <Playground />
    </AmbientBackground>
  );
}
