import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppSessionSnapshot,
  type NimiAppView,
} from '@nimiplatform/app-shell';

const ShellContext = createContext<NimiAppView | null>(null);
const NO_WORKSPACE = { viewKey: null, scope: null } as const;

export function useNimiShell() {
  return useContext(ShellContext) ?? NO_WORKSPACE;
}

function readSnapshot() {
  const shell = getNimiShell();
  return shell?.ready ? shell.snapshot : null;
}

function subscribe(notify: () => void) {
  const controller = new AbortController();
  const { signal } = controller;
  void waitForNimiShell({ signal, timeoutMs: 0 }).then(shell => {
    if (signal.aborted) return;
    shell.addEventListener('nimi:state-change', notify, { signal });
    notify();
  }, () => undefined);
  return () => controller.abort();
}

export function NimiShellProvider({
  children,
  serverSnapshot = null,
}: {
  readonly children: ReactNode;
  readonly serverSnapshot?: NimiAppSessionSnapshot | null;
}) {
  const snapshot = useSyncExternalStore(subscribe, readSnapshot, () => serverSnapshot);
  // A retained view owns the round even while its connection scope is absent.
  const view = snapshot && !snapshot.revoked ? snapshot.view : null;
  return <ShellContext.Provider value={view}>{children}</ShellContext.Provider>;
}
