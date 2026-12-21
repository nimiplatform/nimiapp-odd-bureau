import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { build } from 'vite';
import { parse } from 'yaml';

const root = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const releaseAssets = `_releases/${version}/assets/`;
const manifestSource = parse(readFileSync(path.join(root, 'nimi.app.yaml'), 'utf8'));

const EXPECTED_WEB_BUNDLE_MANIFEST = {
  format: 'nimi.web-bundle/v1',
  app_id: 'nimi.odd-bureau',
  slug: 'odd-bureau',
  version,
  client_id: 'nimi.odd-bureau.web',
  origin: 'https://odd-bureau.nimi.xyz',
  redirect_uri: 'https://odd-bureau.nimi.xyz/',
  official_web_url: 'https://nimi.ai',
  realm_environment_id: 'production',
  entry: 'index.html',
  carriers: ['managed-web', 'web'],
  surface_tone: 'auto',
  access_mode: 'auth-required',
  app_access: ['runtime.consume'],
  ai_slots: [
    {
      slot_id: 'vision',
      capability_contract: 'vision.locate',
      label: 'Object Vision',
      description: 'Find objects and their positions in the photo',
      required: true,
    },
    {
      slot_id: 'main',
      capability_contract: 'text.generate',
      label: 'Story & Play',
      description: 'Create contraption rules, actor demands, mysteries, and dialogue',
      required: true,
    },
    {
      slot_id: 'voice',
      capability_contract: 'audio.synthesize',
      label: 'Object Voice',
      description: 'Read object testimonies and dialogue aloud',
      required: false,
    },
  ],
  safety_profile: manifestSource.safety_profile,
  capability_contract_refs: [
    'vision.locate',
    'text.generate',
    'audio.synthesize',
  ],
  shell_bootstrap: {
    appId: 'nimi.odd-bureau',
    slug: 'odd-bureau',
    displayName: 'Odd Bureau',
    tagline: manifestSource.metadata.storefront.locales.en.tagline,
    description: manifestSource.locales.en.summary,
    highlights: manifestSource.metadata.storefront.locales.en.highlights.map(({ title, description }) => ({ title, description })),
    locales: {
      zh: {
        displayName: manifestSource.locales.zh.display_name,
        tagline: manifestSource.metadata.storefront.locales.zh.tagline,
        description: manifestSource.locales.zh.summary,
        highlights: manifestSource.metadata.storefront.locales.zh.highlights.map(({ title, description }) => ({ title, description })),
      },
    },
    iconUrl: `/_releases/${version}/app-icon.png`,
    introductionUrl: `https://nimi.ai/apps/${manifestSource.public_slug}`,
    clientId: 'nimi.odd-bureau.web',
    officialWebBaseUrl: 'https://nimi.ai',
    realmEnvironmentId: 'production',
    accessMode: 'auth-required',
    surfaceTone: 'auto',
    aiSlots: [
      {
        slotId: 'vision',
        capabilityContract: 'vision.locate',
        label: 'Object Vision',
        description: 'Find objects and their positions in the photo',
        required: true,
      },
      {
        slotId: 'main',
        capabilityContract: 'text.generate',
        label: 'Story & Play',
        description: 'Create contraption rules, actor demands, mysteries, and dialogue',
        required: true,
      },
      {
        slotId: 'voice',
        capabilityContract: 'audio.synthesize',
        label: 'Object Voice',
        description: 'Read object testimonies and dialogue aloud',
        required: false,
      },
    ],
    remoteAccess: { mode: 'direct' },
  },
};

async function withEnv(overrides, fn) {
  const previous = new Map();
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return await fn();
  } finally {
    for (const [key, value] of previous.entries()) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('web local-dev build starts from its remote session entry', async () => {
  const result = await withEnv({ NIMI_DEV_REALM: 'local' }, () =>
    build({
      root,
      configFile: path.join(root, 'vite.web.config.ts'),
      mode: 'web',
      logLevel: 'silent',
      build: { write: false, minify: false },
    }),
  );
  const bundles = Array.isArray(result) ? result : [result];
  const modules = bundles.flatMap(bundle => bundle.output)
    .filter(item => item.type === 'chunk')
    .flatMap(chunk => Object.keys(chunk.modules))
    .map(id => id.replaceAll('\\', '/'));
  assert.ok(modules.some(id => id.endsWith('/src/main.web.tsx')), 'web session entry was not bundled');
  assert.ok(!modules.some(id => id.endsWith('/src/main.tsx')), 'Desktop session entry leaked into the remote bundle');
});

test('web hosted release build enforces published dependencies and projects odd-bureau bundle identity', async () => {
  const result = await withEnv(
    { NIMI_DEV_REALM: undefined, NIMI_WEB_VERSION: version, NIMI_WEB_ARCHIVE: undefined },
    () =>
      build({
        root,
        configFile: path.join(root, 'vite.web.config.ts'),
        mode: 'web-release',
        logLevel: 'silent',
        build: { write: false, minify: false },
      }),
  );
  const bundles = Array.isArray(result) ? result : [result];
  const output = bundles.flatMap(bundle => bundle.output);
  const modules = output
    .filter(item => item.type === 'chunk')
    .flatMap(chunk => Object.keys(chunk.modules))
    .map(id => id.replaceAll('\\', '/'));
  assert.ok(modules.some(id => id.endsWith('/src/main.web.tsx')), 'web-release session entry was not bundled');
  assert.ok(!modules.some(id => id.endsWith('/src/main.tsx')), 'Desktop session entry leaked into the hosted Web bundle');

  const manifestAsset = output.find(item => item.type === 'asset' && item.fileName === 'nimi-web-bundle.json');
  assert.ok(manifestAsset && typeof manifestAsset.source === 'string', 'nimi-web-bundle.json missing');
  const manifest = JSON.parse(manifestAsset.source);
  assert.deepEqual(manifest, EXPECTED_WEB_BUNDLE_MANIFEST);
  assert.ok(
    output.some(item => item.fileName.startsWith(releaseAssets) && item.fileName.endsWith('.js')),
    `versioned JS asset missing under ${releaseAssets}`,
  );
  assert.ok(
    output.some(item => item.fileName.startsWith(releaseAssets) && item.fileName.includes('breakfast-scene') && item.fileName.endsWith('.png')),
    `versioned sample photo missing under ${releaseAssets}`,
  );
});
