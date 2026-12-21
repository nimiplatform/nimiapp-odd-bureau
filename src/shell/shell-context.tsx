import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiAppSessionSnapshot,
  type NimiShellElement,
  type NimiShellEvents,
} from '@nimiplatform/app-shell';

export interface NimiShellContextValue {
  readonly shell: NimiShellElement | null;
  readonly snapshot: NimiAppSessionSnapshot;
  readonly scope: NimiAppScope | null;
  readonly viewKey: string | null;
  readonly retained: boolean;
}

const REVOCATION_REASON_CODES = new Set([
  'RUNTIME_CLIENT_SOURCE_PAUSED',
  'RUNTIME_CLIENT_NOT_ADMITTED',
  'SOURCE_NOT_ALLOWED',
  'RUNTIME_CLIENT_CONTEXT_INVALID',
  'PRIMARY_RUNTIME_BINDING_CHANGED',
  'RUNTIME_CLIENT_SOURCE_CHANGED',
]);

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
  viewKey: null,
  retained: false,
});

export function isSnapshotRevoked(snapshot: NimiAppSessionSnapshot): boolean {
  return Boolean(
    snapshot.pendingRevocation
    || (snapshot.issue?.reasonCode && REVOCATION_REASON_CODES.has(snapshot.issue.reasonCode)),
  );
}

export function deriveShellSessionState(
  snapshot: NimiAppSessionSnapshot,
  explicitScope?: NimiAppScope | null,
  eventState?: {
    readonly revoked?: boolean;
    readonly retained?: boolean;
    readonly viewKey?: string | null;
  },
): {
  readonly scope: NimiAppScope | null;
  readonly viewKey: string | null;
  readonly retained: boolean;
} {
  const revoked = Boolean(eventState?.revoked) || isSnapshotRevoked(snapshot);
  if (revoked || snapshot.identity.status === 'signed-out' || snapshot.identity.status === 'unavailable') {
    return { scope: null, viewKey: null, retained: false };
  }

  const rawScope = explicitScope !== undefined
    ? explicitScope
    : snapshot.webView
      ? snapshot.webView.scope
      : snapshot.runtime.status === 'connected'
        ? snapshot.runtime.scope
        : null;
  const scope = rawScope && !rawScope.signal.aborted ? rawScope : null;

  if (snapshot.webView?.viewKey) {
    return {
      scope,
      viewKey: snapshot.webView.viewKey,
      retained: scope === null,
    };
  }

  if (scope) {
    return {
      scope,
      viewKey: scope.viewKey,
      retained: false,
    };
  }

  if (eventState?.retained && eventState.viewKey && snapshot.identity.status === 'signed-in') {
    return {
      scope: null,
      viewKey: eventState.viewKey,
      retained: true,
    };
  }

  return { scope: null, viewKey: null, retained: false };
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
      const derived = deriveShellSessionState(snapshot, value.scope);
      return {
        shell: value.shell ?? null,
        snapshot,
        scope: derived.scope,
        viewKey: value.viewKey !== undefined ? value.viewKey : derived.viewKey,
        retained: value.retained !== undefined ? value.retained : derived.retained,
      };
    }
    const existing = typeof document !== 'undefined' ? getNimiShell() : null;
    if (existing) {
      const derived = deriveShellSessionState(existing.snapshot, existing.scope);
      return {
        shell: existing,
        snapshot: existing.snapshot,
        scope: derived.scope,
        viewKey: derived.viewKey,
        retained: derived.retained,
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
      let revokedLock = false;
      let lastAuthorizedViewKey: string | null = null;
      let lastEventRetention: { readonly retained: boolean; readonly viewKey: string | null } | undefined;

      const sync = (nextEvent?: {
        readonly revoked?: boolean;
        readonly retained?: boolean;
        readonly viewKey?: string | null;
      }) => {
        const snapshot = shell.snapshot;
        if (nextEvent?.revoked) {
          revokedLock = true;
          lastAuthorizedViewKey = null;
        } else if (
          snapshot.identity.status === 'signed-in'
          && !isSnapshotRevoked(snapshot)
          && snapshot.runtime.status === 'connected'
        ) {
          revokedLock = false;
        }
        if (nextEvent && nextEvent.retained !== undefined) {
          lastEventRetention = { retained: nextEvent.retained, viewKey: nextEvent.viewKey ?? null };
          if (!nextEvent.retained && !nextEvent.viewKey) {
            lastAuthorizedViewKey = null;
          }
        } else if (
          snapshot.runtime.status === 'connected'
          || snapshot.identity.status === 'signed-out'
          || isSnapshotRevoked(snapshot)
        ) {
          lastEventRetention = undefined;
          if (snapshot.identity.status === 'signed-out' || isSnapshotRevoked(snapshot)) {
            lastAuthorizedViewKey = null;
          }
        }
        const derived = deriveShellSessionState(snapshot, shell.scope, {
          revoked: revokedLock,
          retained: lastEventRetention?.retained,
          viewKey: lastEventRetention?.viewKey,
        });
        if (derived.viewKey) {
          lastAuthorizedViewKey = derived.viewKey;
        }
        setState({
          shell,
          snapshot,
          scope: derived.scope,
          viewKey: derived.viewKey,
          retained: derived.retained,
        });
      };

      const onState = () => sync();
      const onScopeChange = (event: NimiShellEvents['nimi:scope-change']) => {
        sync({
          revoked: event.detail.reason === 'revoked',
          retained: event.detail.retained,
          viewKey: event.detail.viewKey,
        });
      };
      const onDisconnected = (event: NimiShellEvents['nimi:disconnected']) => {
        sync({
          retained: event.detail.retained,
          viewKey: event.detail.retained
            ? (shell.snapshot.webView?.viewKey ?? lastEventRetention?.viewKey ?? lastAuthorizedViewKey)
            : null,
        });
      };
      const onRevoked = () => {
        sync({ revoked: true, retained: false, viewKey: null });
      };

      shell.addEventListener('nimi:ready', onState);
      shell.addEventListener('nimi:scope-change', onScopeChange);
      shell.addEventListener('nimi:state-change', onState);
      shell.addEventListener('nimi:disconnected', onDisconnected);
      shell.addEventListener('nimi:revoked', onRevoked);
      onState();
      cleanup = () => {
        shell.removeEventListener('nimi:ready', onState);
        shell.removeEventListener('nimi:scope-change', onScopeChange);
        shell.removeEventListener('nimi:state-change', onState);
        shell.removeEventListener('nimi:disconnected', onDisconnected);
        shell.removeEventListener('nimi:revoked', onRevoked);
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
    const derived = deriveShellSessionState(snapshot, value.scope);
    return {
      shell: value.shell ?? null,
      snapshot,
      scope: derived.scope,
      viewKey: value.viewKey !== undefined ? value.viewKey : derived.viewKey,
      retained: value.retained !== undefined ? value.retained : derived.retained,
    };
  }, [state, value]);

  return <ShellContext.Provider value={contextValue}>{children}</ShellContext.Provider>;
}
