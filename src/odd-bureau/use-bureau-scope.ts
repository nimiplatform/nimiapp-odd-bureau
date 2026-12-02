import { useNimiAppSession } from '@nimiplatform/kit/auth/app';

export function useBureauScope() {
  const { snapshot } = useNimiAppSession();
  if (snapshot.webView) return snapshot.webView.scope;
  return snapshot.runtime.status === 'connected' ? snapshot.runtime.scope : null;
}
