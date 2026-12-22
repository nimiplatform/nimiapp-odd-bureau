import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Minimal DOM harness so React 19 `react-dom/client` mounts the real
// NimiShellProvider + AppNavigationProvider + AuthenticatedShell + Playground + StrikeGame
// components in Node without adding test-only npm dependencies.
function createTestDom() {
  class TestNode extends EventTarget {
    constructor(nodeType, nodeName, ownerDocument) {
      super();
      this.nodeType = nodeType;
      this.nodeName = nodeName;
      this.ownerDocument = ownerDocument;
      this.parentNode = null;
      this.childNodes = [];
    }
    get firstChild() { return this.childNodes[0] ?? null; }
    get lastChild() { return this.childNodes[this.childNodes.length - 1] ?? null; }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 ? this.parentNode.childNodes[idx + 1] ?? null : null;
    }
    get previousSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx > 0 ? this.parentNode.childNodes[idx - 1] ?? null : null;
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === this.ownerDocument || cur.nodeType === 9) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    appendChild(child) {
      if (child.nodeType === 11) {
        for (const item of [...child.childNodes]) this.appendChild(item);
        return child;
      }
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.nodeType === 11) {
        for (const item of [...child.childNodes]) this.insertBefore(item, ref);
        return child;
      }
      if (child.parentNode) child.parentNode.removeChild(child);
      const idx = this.childNodes.indexOf(ref);
      child.parentNode = this;
      if (idx < 0) this.childNodes.push(child);
      else this.childNodes.splice(idx, 0, child);
      return child;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    get textContent() {
      if (this.nodeType === 3 || this.nodeType === 8) return this.data;
      return this.childNodes.map(c => c.textContent).join('');
    }
    set textContent(value) {
      for (const child of [...this.childNodes]) this.removeChild(child);
      if (value !== null && value !== undefined && String(value) !== '') {
        this.appendChild(this.ownerDocument.createTextNode(String(value)));
      }
    }
  }

  class TestCharacterData extends TestNode {
    constructor(nodeType, nodeName, data, ownerDocument) {
      super(nodeType, nodeName, ownerDocument);
      this._data = String(data ?? '');
    }
    get data() { return this._data; }
    set data(value) { this._data = String(value ?? ''); }
    get nodeValue() { return this._data; }
    set nodeValue(value) { this._data = String(value ?? ''); }
  }

  class TestElement extends TestNode {
    constructor(tagName, ownerDocument, namespaceURI = 'http://www.w3.org/1999/xhtml') {
      super(1, tagName.toUpperCase(), ownerDocument);
      this.tagName = this.nodeName;
      this.localName = tagName.toLowerCase();
      this.namespaceURI = namespaceURI;
      this._attrs = new Map();
      this._style = {};
      this.style = new Proxy(this._style, {
        set: (target, prop, value) => { target[prop] = value; return true; },
        get: (target, prop) => {
          if (prop === 'setProperty') return (k, v) => { target[k] = v; };
          if (prop === 'removeProperty') return k => { delete target[k]; };
          return target[prop] ?? '';
        },
      });
      this.classList = {
        add: (...names) => {
          const cur = new Set(this.className.split(/\s+/).filter(Boolean));
          for (const n of names) cur.add(n);
          this.className = [...cur].join(' ');
        },
        remove: (...names) => {
          const cur = new Set(this.className.split(/\s+/).filter(Boolean));
          for (const n of names) cur.delete(n);
          this.className = [...cur].join(' ');
        },
        contains: name => this.className.split(/\s+/).includes(name),
      };
      this._value = '';
      this.defaultValue = '';
      this.checked = false;
      this.disabled = false;
      this.hidden = false;
      this.tabIndex = -1;
    }
    get id() { return this._attrs.get('id') ?? ''; }
    set id(v) { this.setAttribute('id', String(v)); }
    get className() { return this._attrs.get('class') ?? ''; }
    set className(v) { this.setAttribute('class', String(v)); }
    get value() { return this._value; }
    set value(v) { this._value = String(v ?? ''); }
    setAttribute(name, value) {
      const str = String(value);
      this._attrs.set(name, str);
      if (name === 'disabled') this.disabled = true;
      if (name === 'hidden') this.hidden = true;
      if (name === 'value') this._value = str;
    }
    getAttribute(name) { return this._attrs.has(name) ? this._attrs.get(name) : null; }
    hasAttribute(name) { return this._attrs.has(name); }
    removeAttribute(name) {
      this._attrs.delete(name);
      if (name === 'disabled') this.disabled = false;
      if (name === 'hidden') this.hidden = false;
    }
    set innerHTML(html) {
      for (const child of [...this.childNodes]) this.removeChild(child);
      if (html) this.appendChild(this.ownerDocument.createTextNode(String(html)));
    }
    get innerHTML() { return this.textContent; }
    scrollIntoView() {}
    focus() { this.ownerDocument.activeElement = this; }
    blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = this.ownerDocument.body; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300 }; }
    click() {
      if (this.disabled) return;
      this.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }));
    }
    matches(selector) {
      if (selector.startsWith('#')) return this.id === selector.slice(1);
      if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
      const attrMatch = selector.match(/^([a-z0-9-]+)?\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i);
      if (attrMatch) {
        const [, tag, attr, val] = attrMatch;
        if (tag && this.localName !== tag.toLowerCase()) return false;
        if (!this.hasAttribute(attr)) return false;
        return val === undefined ? true : this.getAttribute(attr) === val;
      }
      return this.localName === selector.toLowerCase();
    }
    querySelectorAll(selector) {
      const results = [];
      const walk = node => {
        for (const child of node.childNodes) {
          if (child.nodeType === 1) {
            if (child.matches(selector)) results.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return results;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  }

  class TestHTMLInputElement extends TestElement {
    constructor(ownerDocument) {
      super('input', ownerDocument);
      this.type = 'text';
      this.files = [];
    }
    get value() { return this._value; }
    set value(v) { this._value = String(v ?? ''); }
  }
  class TestHTMLTextAreaElement extends TestElement {
    constructor(ownerDocument) {
      super('textarea', ownerDocument);
    }
    get value() { return this._value; }
    set value(v) { this._value = String(v ?? ''); }
  }
  class TestCanvasElement extends TestElement {
    constructor(ownerDocument) {
      super('canvas', ownerDocument);
      this.width = 0;
      this.height = 0;
    }
    getContext() {
      return { drawImage() {} };
    }
    toBlob(callback, type = 'image/jpeg') {
      callback(new Blob([`canvas:${this.width}x${this.height}`], { type }));
    }
  }

  class TestDocument extends TestNode {
    constructor() {
      super(9, '#document', null);
      this.ownerDocument = this;
      this.documentElement = new TestElement('html', this);
      this.head = new TestElement('head', this);
      this.body = new TestElement('body', this);
      this.documentElement.appendChild(this.head);
      this.documentElement.appendChild(this.body);
      this.appendChild(this.documentElement);
      this.activeElement = this.body;
      this.title = '';
      this.defaultView = null;
      this.oninput = null;
      this.onchange = null;
    }
    createElement(tag) {
      const lower = String(tag).toLowerCase();
      if (lower === 'input') return new TestHTMLInputElement(this);
      if (lower === 'textarea') return new TestHTMLTextAreaElement(this);
      if (lower === 'canvas') return new TestCanvasElement(this);
      return new TestElement(lower, this);
    }
    createElementNS(ns, tag) { return new TestElement(tag, this, ns); }
    createTextNode(data) { return new TestCharacterData(3, '#text', data, this); }
    createComment(data) { return new TestCharacterData(8, '#comment', data, this); }
    createDocumentFragment() { return new TestNode(11, '#document-fragment', this); }
    querySelector(selector) { return this.documentElement.querySelector(selector); }
    querySelectorAll(selector) { return this.documentElement.querySelectorAll(selector); }
    getElementById(id) { return this.querySelector(`#${id}`); }
  }

  // Propagate bubbling events up parentNode so React 19 root delegation receives them.
  const originalDispatch = EventTarget.prototype.dispatchEvent;
  TestNode.prototype.dispatchEvent = function dispatchWithBubbling(event) {
    let current = this;
    Object.defineProperty(event, 'target', { value: this, configurable: true });
    while (current) {
      Object.defineProperty(event, 'currentTarget', { value: current, configurable: true });
      originalDispatch.call(current, event);
      if (!event.bubbles || event.cancelBubble) break;
      current = current.parentNode;
    }
    return !event.defaultPrevented;
  };

  const doc = new TestDocument();
  const win = Object.assign(new EventTarget(), {
    document: doc,
    HTMLElement: TestElement,
    Element: TestElement,
    Node: TestNode,
    HTMLInputElement: TestHTMLInputElement,
    HTMLTextAreaElement: TestHTMLTextAreaElement,
    HTMLIFrameElement: class TestIframe extends TestElement {},
    Event,
    CustomEvent,
    navigator: { language: 'en-US', userAgent: 'NodeTest' },
    location: { protocol: 'https:', href: 'https://odd-bureau.nimi.xyz/' },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({}),
    requestAnimationFrame: fn => setTimeout(fn, 0),
    cancelAnimationFrame: id => clearTimeout(id),
  });
  doc.defaultView = win;

  const createdUrls = [];
  const revokedUrls = [];
  let urlCounter = 0;

  return {
    window: win,
    document: doc,
    createdUrls,
    revokedUrls,
    install() {
      const saved = {
        window: globalThis.window,
        document: globalThis.document,
        HTMLElement: globalThis.HTMLElement,
        Element: globalThis.Element,
        Node: globalThis.Node,
        HTMLInputElement: globalThis.HTMLInputElement,
        HTMLTextAreaElement: globalThis.HTMLTextAreaElement,
        IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT,
        createImageBitmap: globalThis.createImageBitmap,
        createObjectURL: URL.createObjectURL,
        revokeObjectURL: URL.revokeObjectURL,
        navigatorDescriptor: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
      };
      globalThis.window = win;
      globalThis.document = doc;
      globalThis.HTMLElement = TestElement;
      globalThis.Element = TestElement;
      globalThis.Node = TestNode;
      globalThis.HTMLInputElement = TestHTMLInputElement;
      globalThis.HTMLTextAreaElement = TestHTMLTextAreaElement;
      globalThis.IS_REACT_ACT_ENVIRONMENT = true;
      Object.defineProperty(globalThis, 'navigator', { value: { language: 'en-US', userAgent: 'NodeTest' }, configurable: true });
      globalThis.createImageBitmap = async blob => ({
        width: 800,
        height: 600,
        _tag: await blob.text(),
        close() {},
      });
      URL.createObjectURL = () => {
        const url = `blob:odd-bureau-test/${++urlCounter}`;
        createdUrls.push(url);
        return url;
      };
      URL.revokeObjectURL = url => {
        revokedUrls.push(url);
      };
      return () => {
        globalThis.window = saved.window;
        globalThis.document = saved.document;
        globalThis.HTMLElement = saved.HTMLElement;
        globalThis.Element = saved.Element;
        globalThis.Node = saved.Node;
        globalThis.HTMLInputElement = saved.HTMLInputElement;
        globalThis.HTMLTextAreaElement = saved.HTMLTextAreaElement;
        globalThis.IS_REACT_ACT_ENVIRONMENT = saved.IS_REACT_ACT_ENVIRONMENT;
        globalThis.createImageBitmap = saved.createImageBitmap;
        URL.createObjectURL = saved.createObjectURL;
        URL.revokeObjectURL = saved.revokeObjectURL;
        if (saved.navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', saved.navigatorDescriptor);
      };
    },
  };
}

function makeStrikeSave({ id, title, photoPath, photoName }) {
  const props = [
    { id: 'object-1', label: 'Clock', box: { x1: 0.05, y1: 0.1, x2: 0.25, y2: 0.4 } },
    { id: 'object-2', label: 'Book', box: { x1: 0.3, y1: 0.1, x2: 0.5, y2: 0.4 } },
    { id: 'object-3', label: 'Lamp', box: { x1: 0.55, y1: 0.1, x2: 0.75, y2: 0.4 } },
    { id: 'object-4', label: 'Cup', box: { x1: 0.78, y1: 0.1, x2: 0.95, y2: 0.4 } },
  ];
  return {
    language: 'en',
    id,
    photoPath,
    photoName,
    photoSource: 'upload',
    props,
    round: {
      kind: 'strike',
      plan: {
        title,
        situation: 'Everyone on the desk refuses to start until terms are settled.',
        people: [
          { objectId: 'object-1', persona: 'Punctual and tired', offers: [{ task: 'reading', needsCredit: false, needsRest: 'object-3' }] },
          { objectId: 'object-2', persona: 'Proud storyteller', offers: [{ task: 'story', needsCredit: true, needsRest: null }] },
          { objectId: 'object-3', persona: 'Bright stagehand', offers: [{ task: 'stage', needsCredit: false, needsRest: null }] },
          { objectId: 'object-4', persona: 'Warm helper', offers: [{ task: 'stage', needsCredit: false, needsRest: null }] },
        ],
      },
      state: { promises: [], journal: [], performance: null, curtain: 0 },
    },
  };
}

function createMockScope({ viewKey, savedPlay, onWriteJson, onAssetWrite, onReadJson }) {
  const controller = new AbortController();
  const encoder = new TextEncoder();
  const bytes = encoder.encode(`jpeg:${savedPlay?.photoPath ?? 'none'}`);
  return {
    controller,
    scope: {
      viewKey,
      signal: controller.signal,
      features: { modelSettings: true },
      client: {
        storage: {
          async readJson(path) {
            onReadJson?.(path);
            if (path === 'current-play.json' && savedPlay) return { value: structuredClone(savedPlay) };
            throw { reasonCode: 'APP_STORAGE_ENTRY_NOT_FOUND' };
          },
          async writeJson(path, value) {
            if (onWriteJson) return await onWriteJson(path, value);
          },
          assets: {
            async stat() { return { mediaType: 'image/jpeg' }; },
            async read() {
              return {
                asset: { mediaType: 'image/jpeg' },
                body: { async *[Symbol.asyncIterator]() { yield bytes; } },
              };
            },
            async write(input) {
              if (onAssetWrite) return await onAssetWrite(input);
            },
          },
        },
      },
    },
  };
}

async function flush() {
  for (let i = 0; i < 6; i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}

function setTextareaValue(textarea, value) {
  const setter = Object.getOwnPropertyDescriptor(globalThis.HTMLTextAreaElement.prototype, 'value')?.set;
  if (setter) setter.call(textarea, value);
  else textarea.value = value;
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

const outDir = new URL('../.nimi/local/session-continuity-tests/', import.meta.url);
mkdirSync(outDir, { recursive: true });
const bundlePath = new URL('harness.mjs', outDir);
await build({
  stdin: {
    contents: `
      export { default as React, act } from 'react';
      export { createRoot } from 'react-dom/client';
      export { NimiShellProvider, useNimiShell } from './src/shell/shell-context.tsx';
      export { AppNavigationProvider, useAppNavigation } from './src/shell/routes/app-navigation.tsx';
      export { AuthenticatedShell } from './src/shell/authenticated-shell.tsx';
    `,
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
    loader: 'tsx',
  },
  outfile: fileURLToPath(bundlePath),
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  loader: { '.css': 'empty', '.png': 'dataurl' },
  logLevel: 'silent',
});

test('transient disconnect (retained: true) preserves route, partner selection, photo, and unsent negotiation text across reconnect', async () => {
  const dom = createTestDom();
  const restoreEnv = dom.install();
  try {
    const { React, act, createRoot, NimiShellProvider, AppNavigationProvider, AuthenticatedShell, useAppNavigation } = await import(`${bundlePath.href}?t=1`);
    let navRef = null;
    function NavProbe() { navRef = useAppNavigation(); return null; }

    const shellEl = dom.document.createElement('nimi-shell');
    shellEl.ready = true;
    dom.document.body.appendChild(shellEl);

    const saveA = makeStrikeSave({
      id: 'strike-round-a',
      title: 'Midnight Desk Strike',
      photoPath: 'play-scenes/private-a.jpg',
      photoName: 'My Private Desk',
    });

    let readCount = 0;
    const conn1 = createMockScope({
      viewKey: 'connection-1',
      savedPlay: saveA,
      onReadJson: () => { readCount++; },
    });
    const identitySignal = new AbortController().signal;
    shellEl.scope = conn1.scope;
    shellEl.snapshot = {
      identity: { status: 'signed-in', user: { displayName: 'Alice', accountId: 'acct-a' }, viewKey: 'identity-1', signal: identitySignal },
      runtime: { status: 'connected', scope: conn1.scope },
      busy: 'none',
      issue: null,
      pendingRevocation: false,
      revoked: false,
      view: { viewKey: 'web-1-1', scope: conn1.scope },
      webView: { viewKey: 'web-1-1', scope: conn1.scope },
    };

    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container);

    // Mount WITHOUT a parent key remount to prove AuthenticatedShell + Playground themselves preserve state!
    await act(async () => {
      root.render(
        React.createElement(NimiShellProvider, null,
          React.createElement(AppNavigationProvider, null,
            React.createElement(NavProbe),
            React.createElement(AuthenticatedShell),
          ),
        ),
      );
      await flush();
    });

    assert.equal(readCount, 1);
    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'round', roundId: 'strike-round-a' });
    assert.equal(navRef.ready, true);

    // Select Book (object-2) and type unsent negotiation text into #strike-proposal
    const bookButton = container.querySelector('button[aria-label="Select Book"]');
    assert.ok(bookButton, 'Book partner button should be rendered');
    await act(async () => {
      bookButton.click();
      await flush();
    });
    assert.equal(bookButton.classList.contains('selected'), true);

    const textarea = container.querySelector('#strike-proposal');
    assert.ok(textarea, 'Strike proposal textarea should be rendered');
    await act(async () => {
      setTextareaValue(textarea, 'Let Lamp rest first and give Book credit.');
      await flush();
    });
    assert.equal(textarea.value, 'Let Lamp rest first and give Book credit.');

    // Simulate transient disconnect (`retained: true`): abort old connection, retain view.viewKey = 'web-1-1'
    conn1.controller.abort();
    shellEl.scope = null;
    shellEl.snapshot = {
      ...shellEl.snapshot,
      runtime: { status: 'recovering' },
      revoked: false,
      view: { viewKey: 'web-1-1', scope: null },
      webView: { viewKey: 'web-1-1', scope: null },
    };
    await act(async () => {
      shellEl.dispatchEvent(new CustomEvent('nimi:disconnected', { detail: { manual: false, retained: true } }));
      shellEl.dispatchEvent(new CustomEvent('nimi:scope-change', { detail: { scope: null, viewKey: 'web-1-1', retained: true, reason: 'transient-disconnect' } }));
      shellEl.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: shellEl.snapshot } }));
      await flush();
    });

    // CRITICAL ASSERTIONS during transient disconnect:
    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'round', roundId: 'strike-round-a' }, 'Route must NOT reset to home on transient disconnect');
    assert.equal(navRef.ready, true, 'Navigation must stay ready for retained view');
    assert.equal(dom.revokedUrls.length, 0, 'Photo URL must NOT be revoked on transient disconnect');
    assert.equal(container.querySelector('button[aria-label="Select Book"]')?.classList.contains('selected'), true, 'Partner selection must be preserved');
    assert.equal(container.querySelector('#strike-proposal')?.value, 'Let Lamp rest first and give Book credit.', 'Unsent negotiation text must be preserved');
    const submitWhileOffline = container.querySelector('.proposal-composer')?.querySelector('button');
    assert.equal(submitWhileOffline?.disabled, true, 'AI submit button must be disabled while disconnected');

    await act(async () => {
      setTextareaValue(container.querySelector('#strike-proposal'), 'Draft updated while offline.');
    });

    // Simulate reconnect on the SAME view ('web-1-1') with a new connection scope
    const conn2 = createMockScope({
      viewKey: 'connection-2',
      savedPlay: saveA,
      onReadJson: () => { readCount++; },
    });
    shellEl.scope = conn2.scope;
    shellEl.snapshot = {
      ...shellEl.snapshot,
      runtime: { status: 'connected', scope: conn2.scope },
      revoked: false,
      view: { viewKey: 'web-1-1', scope: conn2.scope },
      webView: { viewKey: 'web-1-1', scope: conn2.scope },
    };
    await act(async () => {
      shellEl.dispatchEvent(new CustomEvent('nimi:scope-change', { detail: { scope: conn2.scope, viewKey: 'web-1-1', retained: true, reason: 'connected' } }));
      shellEl.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: shellEl.snapshot } }));
      await flush();
    });

    // CRITICAL ASSERTIONS after reconnect:
    assert.equal(readCount, 1, 'Reconnect to same viewKey must NOT re-restore storage and overwrite local edits');
    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'round', roundId: 'strike-round-a' });
    assert.equal(container.querySelector('button[aria-label="Select Book"]')?.classList.contains('selected'), true);
    assert.equal(container.querySelector('#strike-proposal')?.value, 'Draft updated while offline.');
    const submitAfterReconnect = container.querySelector('.proposal-composer')?.querySelector('button');
    assert.equal(submitAfterReconnect?.disabled, false, 'AI submit button must re-enable after reconnect');

    await act(async () => { root.unmount(); });
  } finally {
    restoreEnv();
  }
});

test('sign-out / revocation clears private photos, revokes object URLs, blocks delayed writes, and re-auth with missing profile isolates sessions cleanly', async () => {
  const dom = createTestDom();
  const restoreEnv = dom.install();
  try {
    const { React, act, createRoot, NimiShellProvider, AppNavigationProvider, AuthenticatedShell, useAppNavigation } = await import(`${bundlePath.href}?t=2`);
    let navRef = null;
    function NavProbe() { navRef = useAppNavigation(); return null; }

    const shellEl = dom.document.createElement('nimi-shell');
    shellEl.ready = true;
    dom.document.body.appendChild(shellEl);

    const saveA = makeStrikeSave({
      id: 'account-a-round',
      title: 'Alice Private Desk',
      photoPath: 'play-scenes/alice.jpg',
      photoName: 'Alice Secret Desk',
    });
    const saveB = makeStrikeSave({
      id: 'account-b-round',
      title: 'Bob Fresh Desk',
      photoPath: 'play-scenes/bob.jpg',
      photoName: 'Bob Desk',
    });

    let releaseDelayedWriteA;
    const delayedWriteAGate = new Promise(r => { releaseDelayedWriteA = r; });
    const writesA = [];
    const writesB = [];

    const connA = createMockScope({
      viewKey: 'connection-1',
      savedPlay: saveA,
      onWriteJson: async (_path, doc) => {
        await delayedWriteAGate;
        writesA.push(doc.id);
      },
    });
    const identitySignalA = new AbortController().signal;
    shellEl.scope = connA.scope;
    // Desktop-style snapshot with transiently missing user display profile (`user: null`)!
    shellEl.snapshot = {
      identity: { status: 'signed-in', user: null, viewKey: 'identity-1', signal: identitySignalA },
      runtime: { status: 'connected', scope: connA.scope },
      busy: 'none',
      issue: null,
      pendingRevocation: false,
      revoked: false,
      view: { viewKey: connA.scope.viewKey, scope: connA.scope },
      webView: null,
    };

    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(NimiShellProvider, null,
          React.createElement(AppNavigationProvider, null,
            React.createElement(NavProbe),
            React.createElement(AuthenticatedShell),
          ),
        ),
      );
      await flush();
    });

    assert.ok(container.textContent.includes('Alice Private Desk'));
    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'round', roundId: 'account-a-round' });
    const alicePhotoUrl = dom.createdUrls[0];
    assert.ok(alicePhotoUrl);

    // User profile arriving or going null again on the SAME viewKey ('connection-1') must NOT wipe work!
    const textareaA = container.querySelector('#strike-proposal');
    await act(async () => {
      setTextareaValue(textareaA, 'Alice unsent draft');
      await flush();
    });
    shellEl.snapshot = {
      ...shellEl.snapshot,
      identity: { status: 'signed-in', user: { displayName: 'Alice' }, viewKey: 'identity-1', signal: identitySignalA },
    };
    await act(async () => {
      shellEl.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: shellEl.snapshot } }));
      await flush();
    });
    assert.equal(container.querySelector('#strike-proposal')?.value, 'Alice unsent draft');

    // Trigger an in-flight write in Account A by proposing & confirming leave for Lamp (object-3)
    const lampBtn = container.querySelector('button[aria-label="Select Lamp"]');
    await act(async () => {
      lampBtn.click();
      await flush();
    });
    const leaveBtn = container.querySelectorAll('button').find(b => b.textContent.includes('Propose leave'));
    assert.ok(leaveBtn, 'Propose leave button should exist');
    await act(async () => {
      leaveBtn.click();
      await flush();
    });
    const confirmBtn = container.querySelectorAll('button').find(b => b.textContent.includes('Confirm this promise'));
    assert.ok(confirmBtn, 'Confirm promise button should exist');
    await act(async () => {
      confirmBtn.click();
      await flush();
    });

    // Only the latched revocation is available after the original issue has cleared.
    connA.controller.abort();
    shellEl.scope = null;
    shellEl.snapshot = {
      identity: { status: 'signed-in', user: { displayName: 'Alice' }, viewKey: 'identity-1', signal: identitySignalA },
      runtime: { status: 'unavailable' },
      busy: 'none',
      issue: null,
      pendingRevocation: false,
      revoked: true,
      view: null,
      webView: null,
    };
    await act(async () => {
      shellEl.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: shellEl.snapshot } }));
      await flush();
    });

    // CRITICAL ASSERTIONS after revocation:
    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'home' }, 'Revocation must reset navigation to home');
    assert.equal(navRef.ready, false, 'Revocation must mark navigation unready');
    assert.ok(dom.revokedUrls.includes(alicePhotoUrl), 'Revocation must revoke private photo object URL');
    assert.ok(!container.textContent.includes('Alice Private Desk'), 'Private round title must be cleared from DOM');
    assert.equal(container.querySelector('#strike-proposal'), null, 'Private strike editor must be unmounted');
    assert.equal(container.querySelector('img'), null, 'Private photo must be removed from DOM');

    // Re-authorize as Account B, ALSO with transiently missing display profile (`user: null`)!
    const connB = createMockScope({
      viewKey: 'connection-2',
      savedPlay: saveB,
      onWriteJson: async (_path, doc) => { writesB.push(doc.id); },
    });
    const identitySignalB = new AbortController().signal;
    shellEl.scope = connB.scope;
    shellEl.snapshot = {
      identity: { status: 'signed-in', user: null, viewKey: 'identity-2', signal: identitySignalB },
      runtime: { status: 'connected', scope: connB.scope },
      busy: 'none',
      issue: null,
      pendingRevocation: false,
      revoked: false,
      view: { viewKey: connB.scope.viewKey, scope: connB.scope },
      webView: null,
    };
    await act(async () => {
      shellEl.dispatchEvent(new CustomEvent('nimi:scope-change', { detail: { scope: connB.scope, viewKey: 'connection-2', retained: false, reason: 'connected' } }));
      shellEl.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: shellEl.snapshot } }));
      await flush();
    });

    // Now let Alice's delayed write settle AFTER Bob's session is live!
    await act(async () => {
      releaseDelayedWriteA();
      await flush();
    });

    assert.deepEqual(writesA, ['account-a-round'], 'The in-flight save settled only in Alice’s storage');
    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'round', roundId: 'account-b-round' });
    assert.ok(container.textContent.includes('Bob Fresh Desk'), 'Account B must restore its own round');
    assert.ok(!container.textContent.includes('Alice Private Desk'), 'Account A data must never reappear in Account B');
    assert.equal(container.querySelector('.save-notice'), null, 'Account A aborted write must NEVER display a save error notice in Account B');
    assert.deepEqual(writesB, [], 'Account A delayed write must NEVER cross-write into Account B storage');

    await act(async () => { root.unmount(); });
  } finally {
    restoreEnv();
  }
});

test('explicit sign-out (retained: false) clears Photo Mystery private state and re-authorizing a new viewKey restores cleanly', async () => {
  const dom = createTestDom();
  const restoreEnv = dom.install();
  try {
    const { React, act, createRoot, NimiShellProvider, AppNavigationProvider, AuthenticatedShell, useAppNavigation } = await import(`${bundlePath.href}?t=3`);
    let navRef = null;
    function NavProbe() { navRef = useAppNavigation(); return null; }

    const shellEl = dom.document.createElement('nimi-shell');
    shellEl.ready = true;
    dom.document.body.appendChild(shellEl);

    const saveA = makeStrikeSave({
      id: 'strike-a',
      title: 'First Session Round',
      photoPath: 'play-scenes/first.jpg',
      photoName: 'First Photo',
    });
    const saveSecond = makeStrikeSave({
      id: 'strike-second',
      title: 'Reauthorized Session Round',
      photoPath: 'play-scenes/second.jpg',
      photoName: 'Second Photo',
    });

    const conn1 = createMockScope({ viewKey: 'connection-1', savedPlay: saveA });
    const identitySignal1 = new AbortController().signal;
    shellEl.scope = conn1.scope;
    shellEl.snapshot = {
      identity: { status: 'signed-in', user: { displayName: 'Alice', accountId: 'acct-a' }, viewKey: 'identity-1', signal: identitySignal1 },
      runtime: { status: 'connected', scope: conn1.scope },
      busy: 'none',
      issue: null,
      pendingRevocation: false,
      revoked: false,
      view: { viewKey: 'web-1-1', scope: conn1.scope },
      webView: { viewKey: 'web-1-1', scope: conn1.scope },
    };

    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(NimiShellProvider, null,
          React.createElement(AppNavigationProvider, null,
            React.createElement(NavProbe),
            React.createElement(AuthenticatedShell),
          ),
        ),
      );
      await flush();
    });

    assert.ok(container.textContent.includes('First Session Round'));
    const firstPhotoUrl = dom.createdUrls[0];

    // Navigate to Photo Mystery route, then transiently disconnect — must stay on mystery!
    await act(async () => {
      await navRef.navigation.push({ id: 'mystery' });
      await flush();
    });
    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'mystery' });

    conn1.controller.abort();
    shellEl.scope = null;
    shellEl.snapshot = {
      ...shellEl.snapshot,
      runtime: { status: 'recovering' },
      revoked: false,
      view: { viewKey: 'web-1-1', scope: null },
      webView: { viewKey: 'web-1-1', scope: null },
    };
    await act(async () => {
      shellEl.dispatchEvent(new CustomEvent('nimi:disconnected', { detail: { manual: false, retained: true } }));
      shellEl.dispatchEvent(new CustomEvent('nimi:scope-change', { detail: { scope: null, viewKey: 'web-1-1', retained: true, reason: 'transient-disconnect' } }));
      shellEl.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: shellEl.snapshot } }));
      await flush();
    });
    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'mystery' }, 'Transient disconnect must keep mystery route');

    // Now explicit sign-out (`retained: false`, `signed-out`)!
    shellEl.scope = null;
    shellEl.snapshot = {
      identity: { status: 'signed-out' },
      runtime: { status: 'disconnected', reason: 'signed-out' },
      busy: 'none',
      issue: null,
      pendingRevocation: false,
      revoked: false,
      view: null,
      webView: null,
    };
    await act(async () => {
      shellEl.dispatchEvent(new CustomEvent('nimi:scope-change', { detail: { scope: null, viewKey: null, retained: false, reason: 'signed-out' } }));
      shellEl.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: shellEl.snapshot } }));
      await flush();
    });

    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'home' }, 'Sign-out must reset route to home');
    assert.equal(navRef.ready, false);
    assert.ok(dom.revokedUrls.includes(firstPhotoUrl), 'Sign-out must revoke first session photo URL');
    assert.ok(!container.textContent.includes('First Session Round'));

    // Re-authorize with a NEW view key ('web-2-1') -> restores ONLY the newly authorized workspace!
    const conn2 = createMockScope({ viewKey: 'connection-2', savedPlay: saveSecond });
    const identitySignal2 = new AbortController().signal;
    shellEl.scope = conn2.scope;
    shellEl.snapshot = {
      identity: { status: 'signed-in', user: { displayName: 'Alice', accountId: 'acct-a' }, viewKey: 'identity-2', signal: identitySignal2 },
      runtime: { status: 'connected', scope: conn2.scope },
      busy: 'none',
      issue: null,
      pendingRevocation: false,
      revoked: false,
      view: { viewKey: 'web-2-1', scope: conn2.scope },
      webView: { viewKey: 'web-2-1', scope: conn2.scope },
    };
    await act(async () => {
      shellEl.dispatchEvent(new CustomEvent('nimi:scope-change', { detail: { scope: conn2.scope, viewKey: 'web-2-1', retained: false, reason: 'connected' } }));
      shellEl.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: shellEl.snapshot } }));
      await flush();
    });

    assert.deepEqual(navRef.navigation.getSnapshot().current.destination, { id: 'round', roundId: 'strike-second' });
    assert.ok(container.textContent.includes('Reauthorized Session Round'));
    assert.ok(!container.textContent.includes('First Session Round'));

    await act(async () => { root.unmount(); });
  } finally {
    restoreEnv();
  }
});

test('late Shell readiness waits for an admitted view and a direct account change replaces the whole negotiation', async () => {
  const dom = createTestDom();
  const restoreEnv = dom.install();
  try {
    const { React, act, createRoot, NimiShellProvider, AppNavigationProvider, AuthenticatedShell, useAppNavigation } = await import(bundlePath);
    let owner;
    function Probe() { owner = useAppNavigation(); return null; }

    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(NimiShellProvider, null,
        React.createElement(AppNavigationProvider, null, React.createElement(Probe), React.createElement(AuthenticatedShell)),
      ));
    });
    assert.equal(owner.ready, false);

    const shell = dom.document.createElement('nimi-shell');
    dom.document.body.appendChild(shell);
    const identityA = new AbortController();
    shell.snapshot = {
      identity: { status: 'signed-in', user: null, viewKey: 'identity-1', signal: identityA.signal },
      runtime: { status: 'connecting' },
      busy: 'none', issue: null, pendingRevocation: false, revoked: false, view: null, webView: null,
    };
    shell.ready = true;
    await act(async () => {
      shell.dispatchEvent(new CustomEvent('nimi:ready', { bubbles: true, detail: { shell, snapshot: shell.snapshot } }));
    });
    assert.equal(owner.ready, false, 'Identity alone cannot open a private round');
    assert.equal(container.querySelector('img'), null);

    const reads = [];
    const connect = async (name, identity, connection) => {
      const { scope, controller } = createMockScope({
        viewKey: connection,
        savedPlay: makeStrikeSave({
          id: 'same-round-id', title: name + ' Desk', photoName: name, photoPath: 'play-scenes/desk.jpg',
        }),
        onReadJson: () => reads.push(name),
      });
      shell.scope = scope;
      shell.snapshot = {
        ...shell.snapshot, identity, runtime: { status: 'connected', scope },
        view: { viewKey: scope.viewKey, scope },
      };
      await act(async () => {
        shell.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: shell.snapshot } }));
        await flush();
      });
      return controller;
    };

    const connectionA = await connect('Alice', shell.snapshot.identity, 'connection-1');
    assert.ok(container.textContent.includes('Alice Desk'));
    const photoA = dom.createdUrls[0];
    await act(async () => { setTextareaValue(container.querySelector('#strike-proposal'), 'Private A'); });
    assert.equal(container.querySelector('#strike-proposal').value, 'Private A');

    connectionA.abort();
    identityA.abort();
    await connect('Bob', { status: 'signed-in', user: null, viewKey: 'identity-2', signal: new AbortController().signal }, 'connection-2');
    assert.deepEqual(reads, ['Alice', 'Bob']);
    assert.ok(dom.revokedUrls.includes(photoA));
    assert.ok(!container.textContent.includes('Alice Desk'));
    assert.ok(container.textContent.includes('Bob Desk'));
    assert.equal(container.querySelector('#strike-proposal').value, '');
    await act(async () => { root.unmount(); });
  } finally {
    restoreEnv();
  }
});
