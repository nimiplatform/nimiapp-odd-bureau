import { NimiConnectionTrigger, useNimiAppSession } from '@nimiplatform/kit/auth/app';
import { language } from './i18n.js';

export function BureauConnection() {
  const { snapshot } = useNimiAppSession();
  return snapshot.webView ? <span className="bureau-connection"><NimiConnectionTrigger language={language} variant="pill" /></span> : null;
}
