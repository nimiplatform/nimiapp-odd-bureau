import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiAppSessionSnapshot,
  type NimiShellElement,
} from '@nimiplatform/app-shell';

export interface NimiShellContextValue {
  readonly shell: NimiShellElement | null;
  readonly snapshot: NimiAppSessionSnapshot;
  readonly scope: NimiAppScope | null;
  readonly slotRevision: number;
}

const DEFAULT_SNAPSHOT: NimiAppSessionSnapshot = Object.freeze({
  identity: { status: 'checking' as const },
  runtime: { status: 'disconnected' as const },
  busy: 'none' as const,
  issue: null,
  pendingRevocation: false,
  webView: null,
});

const DEFAULT_CONTEXT: NimiShellContextValue = Object.freeze({
  shell: null,
  snapshot: DEFAULT_SNAPSHOT,
  scope: null,
  slotRevision: 0,
});

function scopeFromSnapshot(snapshot: NimiAppSessionSnapshot): NimiAppScope | null {
  if (snapshot.webView) return snapshot.webView.scope;
  return snapshot.runtime.status === 'connected' ? snapshot.runtime.scope : null;
}

const ShellContext = createContext<NimiShellContextValue>(DEFAULT_CONTEXT);

export function useNimiShell(): NimiShellContextValue {
  return useContext(ShellContext);
}

export function NimiShellProvider({
  children,
  value,
}: {
  readonly children: ReactNode;
  readonly value?: Partial<NimiShellContextValue>;
}) {
  const [state, setState] = useState<NimiShellContextValue>(() => {
    if (value) {
      const snapshot = value.snapshot ?? DEFAULT_SNAPSHOT;
      return {
        shell: value.shell ?? null,
        snapshot,
        scope: value.scope !== undefined ? value.scope : scopeFromSnapshot(snapshot),
        slotRevision: value.slotRevision ?? 0,
      };
    }
    const existing = typeof document !== 'undefined' ? getNimiShell() : null;
    if (existing) {
      return {
        shell: existing,
        snapshot: existing.snapshot,
        scope: existing.scope,
        slotRevision: 0,
      };
    }
    return DEFAULT_CONTEXT;
  });

  useEffect(() => {
    if (value || typeof document === 'undefined') return;
    const controller = new AbortController();
    let cleanup: (() => void) | undefined;

    const attach = (shell: NimiShellElement) => {
      if (controller.signal.aborted) return;
      const sync = (bumpSlot = false) => {
        setState((prev) => ({
          shell,
          snapshot: shell.snapshot,
          scope: shell.scope,
          slotRevision: bumpSlot ? prev.slotRevision + 1 : prev.slotRevision,
        }));
      };
      const onState = () => sync(false);
      const onSlot = () => sync(true);
      shell.addEventListener('nimi:ready', onState);
      shell.addEventListener('nimi:scope-change', onState);
      shell.addEventListener('nimi:state-change', onState);
      shell.addEventListener('nimi:disconnected', onState);
      shell.addEventListener('nimi:revoked', onState);
      shell.addEventListener('nimi:slot-change', onSlot);
      sync(true);
      cleanup = () => {
        shell.removeEventListener('nimi:ready', onState);
        shell.removeEventListener('nimi:scope-change', onState);
        shell.removeEventListener('nimi:state-change', onState);
        shell.removeEventListener('nimi:disconnected', onState);
        shell.removeEventListener('nimi:revoked', onState);
        shell.removeEventListener('nimi:slot-change', onSlot);
      };
    };

    const existing = getNimiShell();
    if (existing?.ready) {
      attach(existing);
    } else {
      void waitForNimiShell({ signal: controller.signal, timeoutMs: 0 })
        .then(attach)
        .catch(() => undefined);
    }

    return () => {
      controller.abort();
      cleanup?.();
    };
  }, [value]);

  const contextValue = useMemo<NimiShellContextValue>(() => {
    if (!value) return state;
    const snapshot = value.snapshot ?? DEFAULT_SNAPSHOT;
    return {
      shell: value.shell ?? null,
      snapshot,
      scope: value.scope !== undefined ? value.scope : scopeFromSnapshot(snapshot),
      slotRevision: value.slotRevision ?? 0,
    };
  }, [state, value]);

  return <ShellContext.Provider value={contextValue}>{children}</ShellContext.Provider>;
}
