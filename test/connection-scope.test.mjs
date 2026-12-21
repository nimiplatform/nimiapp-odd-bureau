import assert from 'node:assert/strict';
import test from 'node:test';
import { nimiRuntimeJsonToProtoStruct } from '@nimiplatform/sdk/ai';
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Exercise real App orchestration with deterministic client fixtures. These
// tests cover cancellation/ownership, not real AI or Web source acceptance.
const output = new URL('../.nimi/local/scope-tests/', import.meta.url);
mkdirSync(output, { recursive: true });
await build({ entryPoints: [
  'src/odd-bureau/nimi.ts',
  'src/odd-bureau/play-runtime.ts',
  'src/odd-bureau/workspace-write-queue.ts',
  'src/shell/shell-context.tsx',
],
  outdir: fileURLToPath(output), bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' });
const { locatePhoto, ModelRequired, speak, openCase, rememberInventory, readSavedDocument, saveSession, textTurn } = await import(new URL('odd-bureau/nimi.js', output));
const { persistPlay } = await import(new URL('odd-bureau/play-runtime.js', output));
const { WorkspaceWriteQueue } = await import(new URL('odd-bureau/workspace-write-queue.js', output));
const { deriveShellSessionState, isSnapshotRevoked } = await import(new URL('shell/shell-context.js', output));
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const scopeFor = (client, viewKey = 'test') => { const controller = new AbortController(); return { client, signal: controller.signal, viewKey, controller }; };

const readySlots = {
  async get({ slotId }) {
    const capabilityContract = { vision: 'vision.locate', main: 'text.generate' }[slotId];
    assert.ok(capabilityContract, 'speech should be optional');
    return { effectiveSelections: [{ capabilityContract, state: 'ready' }] };
  },
};

test('a missing story model keeps the photo off the upload path until the next attempt', async () => {
  const photo = { blob: new Blob(['photo']) };
  let uploads = 0;
  const scope = scopeFor({
    aiConfig: { get: input => input.slotId === 'main' ? { effectiveSelections: [] } : readySlots.get(input) },
    ai: { artifacts: { uploadStream() { uploads++; throw new Error('upload reached'); } } },
  });
  await assert.rejects(locatePhoto(scope, photo, scope.signal), /故事创作|storytelling/);
  assert.equal(uploads, 0);
  scope.client.aiConfig = readySlots;
  await assert.rejects(locatePhoto(scope, photo, scope.signal), /upload reached/);
  assert.equal(uploads, 1);
});

test('read-aloud uses the voice chosen in Center and pins its speech configuration', async () => {
  const calls = [];
  const scope = scopeFor({
    aiConfig: {
      get: async ({ slotId }) => {
        assert.equal(slotId, 'voice');
        return {
          revision: '7',
          config: { capabilities: [{ capabilityContract: 'audio.synthesize',
            defaults: nimiRuntimeJsonToProtoStruct({ voiceId: 'second' }) }] },
        };
      },
      listOptions: async query => {
        assert.deepEqual(query, { kind: 'preset-voices', slotId: 'voice' });
        return { kind: 'preset-voices', options: ['first', 'second'].map(voiceId => ({ voiceId, supportedLangs: [] })) };
      },
    },
    ai: { scenarioJobs: { submit: async (spec, options) => {
      calls.push([spec.voiceRef, options.selection]);
      throw new Error('submission observed');
    } } },
  });
  await assert.rejects(speak(scope, 'Hello', scope.signal));
  assert.deepEqual(calls, [[{ type: 'preset', id: 'second' }, { slotId: 'voice', expectedRevision: '7' }]]);
  scope.client.aiConfig.listOptions = async () => ({ kind: 'preset-voices', options: [{ voiceId: 'first', supportedLangs: [] }] });
  await assert.rejects(speak(scope, 'Hello', scope.signal), error => error instanceof ModelRequired && error.slotId === 'voice');
  assert.equal(calls.length, 1);
});

test('clearing main mid-round offers the same recovery before and during streaming', async () => {
  const scope = scopeFor({ ai: { text: { streamTurn: async () => {
    throw Object.assign(new Error('missing'), { reasonCode: 'ai-config-not-found' });
  } } } });
  const missingMain = error => error instanceof ModelRequired && error.slotId === 'main';
  await assert.rejects(textTurn(scope, 'Question', scope.signal, 80), missingMain);
  let cancelled = false;
  scope.client.ai.text.streamTurn = async () => ({
    async *[Symbol.asyncIterator]() { yield { type: 'failed', reasonCode: 'AI_CONFIG_INVALID' }; },
    async cancel() { cancelled = true; },
  });
  await assert.rejects(textTurn(scope, 'Question', scope.signal, 80), missingMain);
  assert.equal(cancelled, true);
  const denied = Object.assign(new Error('denied'), { reasonCode: 'local-app-access-denied' });
  scope.client.ai.text.streamTurn = async () => { throw denied; };
  await assert.rejects(textTurn(scope, 'Question', scope.signal, 80), error => error === denied);
});

test('disconnect while reading an image prevents the later artifact upload', async () => {
  const bytes = deferred(); let uploaded = false;
  const scope = scopeFor({ aiConfig: readySlots, ai: { artifacts: { uploadStream() { uploaded = true; } } } });
  const operation = locatePhoto(scope, { blob: { arrayBuffer: () => bytes.promise } }, new AbortController().signal);
  scope.controller.abort(); bytes.resolve(new ArrayBuffer(4));
  await assert.rejects(operation, { name: 'AbortError' }); assert.equal(uploaded, false);
});

test('canceling a case interrupts its photo upload before vision runs', async () => {
  const started = deferred();
  const cases = new AbortController();
  const scope = scopeFor({ aiConfig: readySlots, ai: { artifacts: {
    uploadStream({ body, mimeType, signal }) {
      assert.deepEqual(body, new Uint8Array([1, 2, 3]));
      assert.equal(mimeType, 'image/jpeg');
      started.resolve();
      return new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    },
  } } });
  const operation = locatePhoto(scope, { blob: new Blob([new Uint8Array([1, 2, 3])]) }, cases.signal);
  await started.promise;
  cases.abort();
  await assert.rejects(operation, { name: 'AbortError' });
});

test('disconnect cancels a running text stream and cannot produce a completed story', async () => {
  const started = deferred(), release = deferred(); let canceled = 0;
  const scope = scopeFor({ ai: { text: { async streamTurn() { return {
    async *[Symbol.asyncIterator]() { started.resolve(); await release.promise; yield { type: 'completed', finishReason: 'stop' }; },
    async cancel() { canceled++; release.resolve(); },
  }; } } } });
  const operation = textTurn(scope, 'fixture prompt', new AbortController().signal, 20);
  await started.promise; scope.controller.abort();
  await assert.rejects(operation, { name: 'AbortError' }); assert.ok(canceled > 0);
});

test('disconnect after photo storage prevents the queued game document from being written', async () => {
  const asset = deferred(); let writes = 0;
  const scope = scopeFor({ storage: { assets: { write: () => asset.promise }, writeJson: async () => { writes++; } } });
  const saving = persistPlay(scope, { id: 'round-a', photoPath: '' }, { blob: new Blob(['photo']) });
  scope.controller.abort(); asset.resolve();
  await assert.rejects(saving, { name: 'AbortError' }); assert.equal(writes, 0);
  await assert.rejects(saveSession(scope, { id: 'queued-a' }), { name: 'AbortError' }); assert.equal(writes, 0);
});

test('the same browser Blob cannot reuse another client’s stored photo path', async () => {
  const paths = [], photo = { blob: new Blob(['photo']) };
  const make = () => scopeFor({ storage: { assets: { async write(input) { paths.push(input.relativePath); } }, async writeJson() {} } });
  const a = await persistPlay(make(), { id: 'a', photoPath: '' }, photo);
  const b = await persistPlay(make(), { id: 'b', photoPath: '' }, photo);
  assert.equal(paths.length, 2); assert.notEqual(a.photoPath, b.photoPath);
});

test('missing saves are empty on both carriers; denial and disconnected reads remain failures', async () => {
  for (const reasonCode of ['not-found', 'APP_STORAGE_ENTRY_NOT_FOUND']) {
    assert.deepEqual(await readSavedDocument(scopeFor({ storage: { async readJson() { throw { reasonCode }; } } }), 'round.json'), { value: null });
  }
  const denied = new Error('denied');
  await assert.rejects(readSavedDocument(scopeFor({ storage: { async readJson() { throw denied; } } }), 'round.json'), error => error === denied);
  const read = deferred(), scope = scopeFor({ storage: { readJson: () => read.promise } });
  const operation = readSavedDocument(scope, 'round.json'); scope.controller.abort(); read.resolve({ value: { private: 'old' } });
  await assert.rejects(operation, { name: 'AbortError' });
});

test('only opening a case requires structured output and explains a model refusal', async () => {
  const photo = { blob: new Blob(), name: 'breakfast', source: 'sample' };
  const props = ['cup', 'clock', 'book'].map((label, index) => ({ id: `object-${index + 1}`, label }));
  rememberInventory(photo, props);
  const scope = scopeFor({ ai: { text: { async streamTurn(input) {
    return {
      async *[Symbol.asyncIterator]() {
        if (input.responseFormat?.type === 'json-schema') {
          yield { type: 'failed', reasonCode: 'ai-text-behavior-unsupported' };
        } else {
          yield { type: 'delta', text: 'A clock ticked.' };
          yield { type: 'completed', finishReason: 'stop' };
        }
      },
      async cancel() {},
    };
  } } } });
  await assert.rejects(openCase(scope, photo, 'missing', scope.signal, () => {}), /结构化输出|structured output/);
  assert.equal(await textTurn(scope, 'What did you hear?', scope.signal, 40), 'A clock ticked.');
});

test('desktop singleton client cannot reuse a prior session photoPath across different viewKeys', async () => {
  const paths = [];
  const sharedClient = {
    storage: {
      assets: { async write(input) { paths.push(input.relativePath); } },
      async writeJson() {},
    },
  };
  const photo = { blob: new Blob(['shared-sample-photo']) };
  const sessionA = scopeFor(sharedClient, 'connection-1');
  const sessionB = scopeFor(sharedClient, 'connection-2');
  const first = await persistPlay(sessionA, { id: 'round-a', photoPath: '' }, photo);
  const second = await persistPlay(sessionB, { id: 'round-b', photoPath: '' }, photo);
  assert.equal(paths.length, 2);
  assert.notEqual(first.photoPath, second.photoPath);
});

test('workspace write queue blocks delayed and queued writes from cross-writing into the next account', async () => {
  const queue = new WorkspaceWriteQueue('web-1-1');
  const assetWriteA = deferred();
  const writes = [];
  const outcomes = [];

  const scopeA = scopeFor({
    storage: {
      assets: { write: () => assetWriteA.promise },
      writeJson: async (_path, doc) => { writes.push(['A', doc.id]); },
    },
  }, 'connection-1');
  const scopeB = scopeFor({
    storage: {
      assets: { write: async () => {} },
      writeJson: async (_path, doc) => { writes.push(['B', doc.id]); },
    },
  }, 'connection-2');

  const photoA = { blob: new Blob(['private-a']) };
  const photoB = { blob: new Blob(['private-b']) };

  const writeA1 = queue.enqueue(scopeA, 'web-1-1', {
    run: ({ scope, signal }) => persistPlay(scope, { id: 'round-a-1', photoPath: '' }, photoA, signal),
    onSuccess: () => outcomes.push('A1-ok'),
    onFailure: () => outcomes.push('A1-fail'),
  });
  const writeA2 = queue.enqueue(scopeA, 'web-1-1', {
    run: ({ scope, signal }) => persistPlay(scope, { id: 'round-a-2', photoPath: '' }, photoA, signal),
    onSuccess: () => outcomes.push('A2-ok'),
    onFailure: () => outcomes.push('A2-fail'),
  });

  // Account A signs out / is revoked BEFORE assetWriteA finishes; Account B signs in immediately.
  queue.reset(null);
  queue.reset('web-2-1');

  // Account B's write must proceed immediately without waiting for Account A's hung promise.
  await queue.enqueue(scopeB, 'web-2-1', {
    run: ({ scope, signal }) => persistPlay(scope, { id: 'round-b-1', photoPath: '' }, photoB, signal),
    onSuccess: () => outcomes.push('B1-ok'),
    onFailure: () => outcomes.push('B1-fail'),
  });

  // Now Account A's delayed asset write finally resolves (even without scopeA.controller.abort()!).
  assetWriteA.resolve();
  await Promise.all([writeA1, writeA2]);

  assert.deepEqual(writes, [['B', 'round-b-1']]);
  assert.deepEqual(outcomes, ['B1-ok']);
});

test('workspace write queue reports transient disconnect failure without clobbering a later reconnect write', async () => {
  const queue = new WorkspaceWriteQueue('web-1-1');
  const writeGate = deferred();
  const notices = [];

  const scope1 = scopeFor({
    storage: {
      assets: { write: () => writeGate.promise },
      writeJson: async () => {},
    },
  }, 'connection-1');
  const scope2 = scopeFor({
    storage: {
      assets: { write: async () => {} },
      writeJson: async () => {},
    },
  }, 'connection-2');
  const photo = { blob: new Blob(['photo']) };

  const first = queue.enqueue(scope1, 'web-1-1', {
    run: ({ scope, signal }) => persistPlay(scope, { id: 'round-1', photoPath: '' }, photo, signal),
    onSuccess: () => notices.push('saved-1'),
    onFailure: () => notices.push('unsaved-1'),
  });
  // Transient disconnect: scope1 aborts, workspace viewKey 'web-1-1' stays owned (no reset).
  scope1.controller.abort();
  writeGate.resolve();
  await first;
  assert.deepEqual(notices, ['unsaved-1']);

  // Reconnect with scope2 on the same viewKey clears the notice cleanly.
  await queue.enqueue(scope2, 'web-1-1', {
    run: ({ scope, signal }) => persistPlay(scope, { id: 'round-1', photoPath: '' }, photo, signal),
    onSuccess: () => notices.push('saved-2'),
    onFailure: () => notices.push('unsaved-2'),
  });
  assert.deepEqual(notices, ['unsaved-1', 'saved-2']);
});

test('shell session derivation distinguishes view ownership from live scope across transient disconnect, revocation, and missing profile', () => {
  const idSignal = new AbortController().signal;
  const s1 = scopeFor({}, 'connection-1');
  const s2 = scopeFor({}, 'connection-2');

  const connectedWeb = {
    identity: { status: 'signed-in', user: { displayName: 'Alice' }, viewKey: 'identity-1', signal: idSignal },
    runtime: { status: 'connected', scope: s1 },
    busy: 'none',
    issue: null,
    pendingRevocation: false,
    webView: { viewKey: 'web-1-1', scope: s1 },
  };
  assert.deepEqual(deriveShellSessionState(connectedWeb), { scope: s1, viewKey: 'web-1-1', retained: false });

  // Transient disconnect (`retained: true`): same viewKey, null scope, retained true.
  const transientWeb = {
    ...connectedWeb,
    runtime: { status: 'recovering' },
    webView: { viewKey: 'web-1-1', scope: null },
  };
  assert.deepEqual(deriveShellSessionState(transientWeb), { scope: null, viewKey: 'web-1-1', retained: true });

  // Reconnect on same webView: same viewKey, new live scope.
  const reconnectedWeb = {
    ...connectedWeb,
    runtime: { status: 'connected', scope: s2 },
    webView: { viewKey: 'web-1-1', scope: s2 },
  };
  assert.deepEqual(deriveShellSessionState(reconnectedWeb), { scope: s2, viewKey: 'web-1-1', retained: false });

  // Revocation while identity still shows signed-in: immediately clears viewKey & scope.
  const pausedWeb = {
    ...connectedWeb,
    runtime: { status: 'unavailable' },
    webView: null,
    issue: { area: 'runtime', message: 'Paused', reasonCode: 'RUNTIME_CLIENT_SOURCE_PAUSED' },
  };
  assert.equal(isSnapshotRevoked(pausedWeb), true);
  assert.deepEqual(deriveShellSessionState(pausedWeb), { scope: null, viewKey: null, retained: false });

  // Sign-out: clears viewKey & scope.
  const signedOut = {
    ...connectedWeb,
    identity: { status: 'signed-out' },
    runtime: { status: 'disconnected', reason: 'signed-out' },
    webView: null,
  };
  assert.deepEqual(deriveShellSessionState(signedOut), { scope: null, viewKey: null, retained: false });

  // Desktop with transiently missing display profile (`user: null`) keeps its authorized viewKey.
  const desktopMissingProfile = {
    identity: { status: 'signed-in', user: null, viewKey: 'identity-1', signal: idSignal },
    runtime: { status: 'connected', scope: s1 },
    busy: 'none',
    issue: null,
    pendingRevocation: false,
    webView: null,
  };
  assert.deepEqual(deriveShellSessionState(desktopMissingProfile), { scope: s1, viewKey: 'connection-1', retained: false });
});
