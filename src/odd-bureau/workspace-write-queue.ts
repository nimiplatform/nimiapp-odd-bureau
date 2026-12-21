import type { NimiAppScope } from '@nimiplatform/app-shell';

export interface WorkspaceWriteContext {
  readonly scope: NimiAppScope;
  readonly viewKey: string;
  readonly signal: AbortSignal;
}

export interface WorkspaceWriteCallbacks<TResult> {
  readonly run: (context: WorkspaceWriteContext) => Promise<TResult>;
  readonly onSuccess?: (result: TResult) => void;
  readonly onFailure?: (error: unknown) => void;
}

/**
 * Serializes storage writes for a single owned workspace (`viewKey` + epoch).
 *
 * - Transient disconnects (`retained: true`, same `viewKey`) abort only the old
 *   connection's `scope.signal`, keeping the workspace epoch intact so failure
 *   notices remain accurate for the active view until a newer write succeeds.
 * - Sign-out, revocation, or switching `viewKey` (`retained: false`) calls
 *   `reset(nextViewKey)`: increments epoch, aborts the workspace signal, and
 *   detaches the promise chain so delayed/queued writes can never execute into
 *   another account's storage or mutate the next workspace's UI state.
 */
export class WorkspaceWriteQueue {
  private epoch = 0;
  private latestSeq = 0;
  private ownerViewKey: string | null;
  private controller = new AbortController();
  private chain: Promise<void> = Promise.resolve();

  constructor(initialViewKey: string | null = null) {
    this.ownerViewKey = initialViewKey;
  }

  get currentViewKey(): string | null {
    return this.ownerViewKey;
  }

  get currentEpoch(): number {
    return this.epoch;
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  isOwned(epoch: number, viewKey: string | null): boolean {
    return (
      viewKey !== null
      && this.epoch === epoch
      && this.ownerViewKey === viewKey
      && !this.controller.signal.aborted
    );
  }

  ensureActive(): void {
    if (this.controller.signal.aborted) {
      this.controller = new AbortController();
    }
  }

  reset(nextViewKey: string | null): void {
    this.epoch += 1;
    this.latestSeq = 0;
    this.controller.abort();
    this.controller = new AbortController();
    this.chain = Promise.resolve();
    this.ownerViewKey = nextViewKey;
  }

  dispose(): void {
    this.epoch += 1;
    this.latestSeq = 0;
    this.controller.abort();
    this.chain = Promise.resolve();
    this.ownerViewKey = null;
  }

  enqueue<TResult>(
    scope: NimiAppScope | null,
    viewKey: string | null,
    callbacks: WorkspaceWriteCallbacks<TResult>,
  ): Promise<void> {
    if (!viewKey || this.ownerViewKey !== viewKey || this.controller.signal.aborted) {
      return Promise.resolve();
    }
    const capturedEpoch = this.epoch;
    const capturedViewKey = viewKey;
    const workspaceSignal = this.controller.signal;
    const seq = ++this.latestSeq;

    if (!scope || scope.signal.aborted) {
      callbacks.onFailure?.(new DOMException('Runtime scope is disconnected.', 'AbortError'));
      return Promise.resolve();
    }

    const capturedScope = scope;
    const next = this.chain.then(async () => {
      if (!this.isOwned(capturedEpoch, capturedViewKey)) return;
      if (capturedScope.signal.aborted) {
        if (this.latestSeq === seq) {
          callbacks.onFailure?.(capturedScope.signal.reason ?? new DOMException('Runtime scope aborted.', 'AbortError'));
        }
        return;
      }
      const result = await callbacks.run({
        scope: capturedScope,
        viewKey: capturedViewKey,
        signal: workspaceSignal,
      });
      if (!this.isOwned(capturedEpoch, capturedViewKey)) return;
      callbacks.onSuccess?.(result);
    }).catch((error) => {
      if (!this.isOwned(capturedEpoch, capturedViewKey)) return;
      if (this.latestSeq === seq) {
        callbacks.onFailure?.(error);
      }
    });

    this.chain = next;
    return next;
  }
}
