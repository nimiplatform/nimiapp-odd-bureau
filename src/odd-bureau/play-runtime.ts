import type { NimiAppScope } from '@nimiplatform/app-shell';
import { readNimiAppAssetBlob } from '@nimiplatform/kit/core/app-asset-media';
import { t, language } from './i18n.js';
import type { Prop } from './game.js';
import { readSavedDocument, locatePhoto, photoFromFile, rememberInventory, textTurn, type Photo } from './nimi.js';
import { commitPromises, proposalPrompt, performancePrompt, initialMachine, jsonObject, machinePrompt, parseActions, parseMachine, parsePerformance, parseStrike, parsePlaySave, planRepairPrompt, shortText, strikePrompt, strikeReady, type PlaySave, type PlayRound, type PromiseAction, type StrikePlan } from './play-rules.js';
import type { JsonValue } from '@nimiplatform/sdk/types';

// Scope cached photo paths by both client instance and connection/view key so
// re-authorizing on Desktop's singleton client cannot reuse a prior session's path.
const photoPaths = new WeakMap<NimiAppScope['client'], Map<string, WeakMap<Blob, string>>>();
function pathsFor(scope: NimiAppScope) {
  let byView = photoPaths.get(scope.client);
  if (!byView) { byView = new Map(); photoPaths.set(scope.client, byView); }
  let paths = byView.get(scope.viewKey);
  if (!paths) { paths = new WeakMap(); byView.set(scope.viewKey, paths); }
  return paths;
}

// @nimi-authority: rule.odd-bureau.playground.photo
export async function preparePlay(scope: NimiAppScope, photo: Photo, kind: PlayRound['kind'], signal: AbortSignal, status: (text: string) => void, found: (props: Prop[]) => void): Promise<PlaySave> {
  signal = AbortSignal.any([scope.signal, signal]);
  signal.throwIfAborted();
  status(t("正在认领照片里的物品…"));
  const props = await locatePhoto(scope, photo, signal, found);
  status(kind === 'machine' ? t("给每件物品一条奇怪又讲理的规则…") : t("听听大家为什么不肯开工…"));
  const prompt = kind === 'machine' ? machinePrompt(props) : strikePrompt(props);
  let draft = await textTurn(scope, prompt, signal, kind === 'machine' ? 1800 : 2600);
  const parse = (): PlayRound => kind === 'machine'
    ? { kind, plan: parseMachine(jsonObject(draft), props), state: initialMachine() }
    : { kind, plan: parseStrike(jsonObject(draft), props), state: { promises: [], journal: [], performance: null, curtain: 0 } };
  let round: PlayRound;
  try { round = parse(); }
  catch (error) {
    signal.throwIfAborted();
    status(t("让 AI 补齐刚才没说清的规则…"));
    draft = await textTurn(scope, planRepairPrompt(prompt, draft, error), signal, 2800);
    round = parse();
  }
  signal.throwIfAborted();
  return { language, id: crypto.randomUUID(), photoPath: pathsFor(scope).get(photo.blob) ?? '', photoName: photo.name, photoSource: photo.source, props, round };
}

export async function interpretProposal(scope: NimiAppScope, plan: StrikePlan, props: Prop[], promises: PromiseAction[], message: string, signal: AbortSignal) {
  const text = await textTurn(scope, proposalPrompt(plan, props, promises, message), signal, 1000);
  const response = jsonObject(text);
  return { reply: shortText(response.reply, 350), actions: parseActions(response.actions, props) };
}

// @nimi-authority: rule.odd-bureau.playground.promises
export async function writePerformance(scope: NimiAppScope, plan: StrikePlan, props: Prop[], promises: PromiseAction[], signal: AbortSignal): Promise<string[]> {
  const state = commitPromises(plan, [], promises);
  if (!strikeReady(state)) throw new Error(t("先落实休假、署名和三份工作，故事会才能开场。"));
  const text = await textTurn(scope, performancePrompt(props), signal, 1000);
  return parsePerformance(jsonObject(text));
}

// @nimi-authority: rule.odd-bureau.playground.persistence
export async function persistPlay(scope: NimiAppScope, save: PlaySave, photo: Photo, signal?: AbortSignal): Promise<PlaySave> {
  const guard = signal ? AbortSignal.any([scope.signal, signal]) : scope.signal;
  guard.throwIfAborted();
  const paths = pathsFor(scope);
  let photoPath = save.photoPath || paths.get(photo.blob);
  if (!photoPath) {
    photoPath = `play-scenes/${crypto.randomUUID()}.jpg`;
    await scope.client.storage.assets.write({ relativePath: photoPath, body: photo.blob, mediaType: 'image/jpeg' });
    guard.throwIfAborted();
    paths.set(photo.blob, photoPath);
  }
  guard.throwIfAborted();
  const next = { ...save, photoPath };
  await scope.client.storage.writeJson('current-play.json', JSON.parse(JSON.stringify(next)) as JsonValue);
  guard.throwIfAborted();
  return next;
}

export async function restorePlay(scope: NimiAppScope, signal?: AbortSignal): Promise<{ save: PlaySave; photo: Photo } | null> {
  const guard = signal ? AbortSignal.any([scope.signal, signal]) : scope.signal;
  const document = await readSavedDocument(scope, 'current-play.json', guard);
  if (document.value === null) return null;
  const save = parsePlaySave(document.value);
  if (save.language !== language) return null;
  const blob = await readNimiAppAssetBlob(scope.client.storage.assets, save.photoPath, guard);
  const photo = { ...await photoFromFile(blob, save.photoName), source: save.photoSource };
  if (guard.aborted) { URL.revokeObjectURL(photo.url); guard.throwIfAborted(); }
  rememberInventory(photo, save.props);
  pathsFor(scope).set(photo.blob, save.photoPath);
  return { save, photo };
}
