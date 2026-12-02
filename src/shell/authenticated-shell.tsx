import { useNimiAppSession } from '@nimiplatform/kit/auth/app';
import { t } from '../odd-bureau/i18n.js';
import { AmbientBackground } from '@nimiplatform/kit/ui';
import { ProductArea } from './routes/product-area.js';
import { useEffect } from 'react';
import { useAppNavigation } from './routes/app-navigation.js';

// The ready subtree declares availability; its teardown fences App navigation.
export function AuthenticatedShell() {
  const { snapshot } = useNimiAppSession();
  const { setReady } = useAppNavigation();
  useEffect(() => { setReady(true); return () => setReady(false); }, [setReady]);
  return (
    <AmbientBackground
      variant="mesh"
      className="app-shell"
      data-testid="nimi-app-shell"
    >
      {snapshot.webView && !snapshot.webView.scope && <div role="status" className="bureau-reconnecting">{t("主电脑连接已中断。可以继续编辑，重连后再提交。")}</div>}
      <ProductArea />
    </AmbientBackground>
  );
}
