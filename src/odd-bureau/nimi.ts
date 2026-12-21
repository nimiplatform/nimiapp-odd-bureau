// @nimi-authority: rule.odd-bureau.playground.language
import { t, language, supportsLanguage } from './i18n.js';
import type { NimiAppScope } from '@nimiplatform/app-shell';
import { runtimeAIConfigStructToJson } from '@nimiplatform/sdk/ai';
import { readNimiAppAssetBlob } from '@nimiplatform/kit/core/app-asset-media';
import { createNimiLocalAppRuntimeScenarioJobClient, isNimiStorageNotFoundError, type NimiLocalAppTextTurnInput } from '@nimiplatform/sdk/app';
import { runNimiRuntimeScenarioJob } from '@nimiplatform/sdk/runtime';
import { ExecutionMode, RoutePolicyConstraint, ScenarioType, VisionLocateGeometry } from '@nimiplatform/sdk/runtime/generated';
import { runRuntimeSpeechSynthesize } from '@nimiplatform/kit/features/generation/runtime';
import { casePrompt, caseResponseFormat, dialoguePrompt, overlap, parseMystery, parseSession, propsFromLocate, type Character, type MoodId, type Prop, type Session } from './game.js';
import type { JsonValue } from '@nimiplatform/sdk/types';

export type Photo = { url: string; blob: Blob; name: string; width: number; height: number; source: 'sample' | 'upload' };
export type Stage = 'locating' | 'writing';
export class ModelRequired extends Error {
  readonly slotId: 'main' | 'voice' | 'vision';

  constructor(slotId: ModelRequired['slotId'], message: string) {
    super(message);
    this.slotId = slotId;
  }
}

function configError(error: unknown, slotId: ModelRequired['slotId']): unknown {
  const code = typeof error === 'object' && error !== null && 'reasonCode' in error
    ? String(error.reasonCode).toUpperCase().replaceAll('-', '_') : '';
  if (code !== 'AI_CONFIG_NOT_FOUND' && code !== 'AI_CONFIG_INVALID') return error;
  if (slotId === 'voice') return new ModelRequired(slotId, t("朗读需要语音模型。你也可以继续阅读。"));
  if (slotId === 'vision') return new ModelRequired(slotId, t("需要物品识别模型。选好后可以用这张照片重试。"));
  return new ModelRequired(slotId, t("继续这局游戏需要故事创作模型。"));
}

async function readSlot(scope: NimiAppScope, slotId: ModelRequired['slotId']) {
  try {
    return await scope.client.aiConfig.get({ slotId });
  } catch (error) {
    throw configError(error, slotId);
  }
}

const inventories = new WeakMap<Blob, Prop[]>();

export async function photoFromFile(file: Blob, name: string): Promise<Photo> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error(t("请选择 JPG、PNG 或 WebP 照片。"));
  if (file.size > 32 * 1024 * 1024) throw new Error(t("这张照片超过 32 MB，请换一张小一点的照片。"));
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error(t("照片没有成功打开，请换一张完整的 JPG、PNG 或 WebP 图片。")); }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error(t("照片处理失败，请换一张重试。"))), 'image/jpeg', 0.9));
  return { url: URL.createObjectURL(blob), blob, name: name.trim().slice(0, 200) || t("我的照片"), width: canvas.width, height: canvas.height, source: 'upload' };
}

export async function samplePhoto(): Promise<Photo> {
  const response = await fetch(new URL('./breakfast-scene.png', import.meta.url));
  if (!response.ok) throw new Error(t("开箱场景没有加载成功，请重新打开 App，或上传自己的照片。"));
  return { ...await photoFromFile(await response.blob(), t("早餐之后")), source: 'sample' };
}

export async function textTurn(scope: NimiAppScope, prompt: string, signal: AbortSignal, maxTokens: number, options: {
  onDelta?: (text: string) => void;
  responseFormat?: NimiLocalAppTextTurnInput['responseFormat'];
} = {}): Promise<string> {
  signal = AbortSignal.any([scope.signal, signal]);
  signal.throwIfAborted();
  let stream: Awaited<ReturnType<typeof scope.client.ai.text.streamTurn>> | undefined;
  const cancel = () => { void stream?.cancel().catch(() => undefined); };
  try {
    stream = await scope.client.ai.text.streamTurn({
      messages: [{ role: 'user', text: prompt }],
      temperature: 0.8,
      maxTokens,
      responseFormat: options.responseFormat,
      selection: { slotId: 'main' },
    });
    let text = ''; let complete = false;
    signal.addEventListener('abort', cancel, { once: true });
    signal.throwIfAborted();
    for await (const event of stream) {
      signal.throwIfAborted();
      if (event.type === 'failed') {
        throw Object.assign(new Error(t("故事暂时无法继续（{0}）。请检查 Nimi 的文字生成能力后重试。", event.reasonCode)), { reasonCode: event.reasonCode });
      }
      if (event.type === 'delta') { text += event.text; options.onDelta?.(text); }
      if (event.type === 'completed') {
        if (event.finishReason !== 'stop') throw new Error(t("这段故事没有写完，请再试一次。"));
        complete = true;
      }
    }
    if (!complete || !text.trim()) throw new Error(t("没有收到完整的故事，请重试。"));
    return text;
  } catch (error) {
    throw configError(error, 'main');
  } finally {
    signal.removeEventListener('abort', cancel);
    await stream?.cancel().catch(() => undefined);
  }
}

// @nimi-authority: rule.nimi.sdks.feature-clients.r102
export async function locatePhoto(scope: NimiAppScope, photo: Photo, signal: AbortSignal, onFound?: (props: Prop[]) => void): Promise<Prop[]> {
  signal = AbortSignal.any([scope.signal, signal]);
  signal.throwIfAborted();
  let props = inventories.get(photo.blob);
  if (!props) {
    const [image, vision, story] = await Promise.all([
      photo.blob.arrayBuffer(),
      readSlot(scope, 'vision'),
      readSlot(scope, 'main'),
    ]);
    signal.throwIfAborted();
    if (!vision.effectiveSelections.some(item => item.capabilityContract === 'vision.locate' && item.state === 'ready')) {
      throw new ModelRequired('vision', t("需要物品识别模型。选好后可以用这张照片重试。"));
    }
    if (!story.effectiveSelections.some(item => item.capabilityContract === 'text.generate' && item.state === 'ready')) {
      throw new ModelRequired('main', t("需要故事创作模型。选好后可以用这张照片重试。"));
    }
    const bytes = new Uint8Array(image);
    const upload = await scope.client.ai.artifacts.uploadStream({ body: bytes, mimeType: 'image/jpeg', signal });
    signal.throwIfAborted();
  // A locate label may echo the query. Query one object category at a time;
  // a match supplies its real geometry, while its identity comes from that exact query.
  const subjects = [
    ['a cup or mug', t("杯子")], ['a book', t("书本")], ['a lamp', t("灯")], ['a potted plant', t("盆栽")],
    ['a clock', t("时钟")], ['a whole fruit', t("水果")], ['headphones', t("耳机")], ['a key', t("钥匙")],
    ['a bottle', t("瓶子")], ['a toy', t("玩具")], ['a bag', t("包")], ['a phone', t("手机")],
    ['a pair of shoes', t("鞋子")], ['a chair', t("椅子")], ['a computer keyboard', t("键盘")], ['a pen', t("笔")],
    ['a bowl or plate', t("餐盘")], ['a picture frame', t("相框")], ['a cushion', t("抱枕")], ['a bicycle', t("自行车")],
  ];
  props = [];
  for (const [query, label] of subjects) {
    signal.throwIfAborted();
    const located = await runNimiRuntimeScenarioJob({
    ai: createNimiLocalAppRuntimeScenarioJobClient(scope.client.ai, { slotId: 'vision' }),
    request: {
      head: { appId: 'nimi.odd-bureau', subjectUserId: '', timeoutMs: 0, routePolicy: RoutePolicyConstraint.UNSPECIFIED }, scenarioType: ScenarioType.VISION_LOCATE, executionMode: ExecutionMode.ASYNC_JOB,
      spec: { spec: { oneofKind: 'visionLocate', visionLocate: {
        imageArtifactId: upload.artifactId,
        query,
        geometry: VisionLocateGeometry.BOX,
      } } },
      requestId: '', idempotencyKey: '', labels: {}, extensions: [],
    }, signal, abortReason: 'player-canceled-case',
  });
  signal.throwIfAborted();
  if (!located.visionLocate) throw new Error(t("没有收到照片里的物品位置，请重新开案。"));
  const result = located.visionLocate;
  const matches = propsFromLocate({ imageArtifactId: result.imageArtifactId, width: result.width, height: result.height,
    locations: result.locations.map(location => {
      if (location.geometry.oneofKind !== 'box') throw new Error(t("照片定位没有返回物品边界，请重新开案。"));
      return { type: 'box', ...location.geometry.box, label };
    }),
  }, 0);
  for (const match of matches) {
    if (props.some(prop => overlap(prop.box, match.box) > 0.6)) continue;
    props.push({ ...match, id: `object-${props.length + 1}` });
    if (props.length === 6) break;
  }
  onFound?.([...props]);
  if (props.length === 6) break;
  }
  if (props.length < 3) throw new Error(t("这张照片里还没找到至少三件可以登场的物品。试试杯子、书、台灯、玩具等物品分开摆放的照片。"));
  inventories.set(photo.blob, props);
  }
  onFound?.([...props]);
  return props;
}

export function rememberInventory(photo: Photo, props: Prop[]): void { inventories.set(photo.blob, props); }

export async function openCase(scope: NimiAppScope, photo: Photo, mood: MoodId, signal: AbortSignal, onStage: (stage: Stage) => void, onFound?: (props: Prop[]) => void): Promise<Session> {
  signal = AbortSignal.any([scope.signal, signal]);
  signal.throwIfAborted();
  onStage('locating');
  const props = await locatePhoto(scope, photo, signal, onFound);
  onStage('writing');
  const text = await textTurn(scope, casePrompt(props, mood), signal, 3500, { responseFormat: caseResponseFormat(props) }).catch(error => {
    const reason = typeof error === 'object' && error !== null && 'reasonCode' in error ? String(error.reasonCode) : '';
    if (reason.toUpperCase().replaceAll('-', '_') === 'AI_TEXT_BEHAVIOR_UNSUPPORTED') {
      throw new ModelRequired('main', t("开案需要支持结构化输出的文字模型。"));
    }
    throw error;
  });
  const mystery = parseMystery(text, props);
  signal.throwIfAborted();
  return { language, id: crypto.randomUUID(), createdAt: new Date().toISOString(), photoPath: '', photoName: photo.name, photoSource: photo.source,
    props, mood, mystery, discovered: [], evidence: [], messages: {}, accusation: null };
}

export function interrogate(scope: NimiAppScope, session: Session, character: Character, question: string, signal: AbortSignal, onDelta: (text: string) => void): Promise<string> {
  return textTurn(scope, dialoguePrompt(session, character, question), signal, 400, { onDelta });
}

export async function speak(scope: NimiAppScope, text: string, signal: AbortSignal): Promise<string> {
  signal = AbortSignal.any([scope.signal, signal]);
  signal.throwIfAborted();
  const snapshot = await readSlot(scope, 'voice');
  signal.throwIfAborted();
  const intent = snapshot.config?.capabilities.find(item => item.capabilityContract === 'audio.synthesize');
  if (!intent) throw new ModelRequired('voice', t("朗读需要语音模型。你也可以继续阅读。"));
  const chosen = runtimeAIConfigStructToJson(intent.defaults).voiceId;
  const catalog = await scope.client.aiConfig.listOptions({ kind: 'preset-voices', slotId: 'voice' });
  signal.throwIfAborted();
  const voice = catalog.kind === 'preset-voices' && catalog.options.find(option =>
    (!chosen || option.voiceId === chosen) && supportsLanguage(option.supportedLangs));
  if (!voice) throw new ModelRequired('voice', t("当前声音不支持这种语言。可以换个声音，或继续阅读。"));
  const result = await runRuntimeSpeechSynthesize({
    runtime: { ai: createNimiLocalAppRuntimeScenarioJobClient(scope.client.ai, { selection: { slotId: 'voice', expectedRevision: snapshot.revision } }) }, appId: 'nimi.odd-bureau',
    text, language, audioFormat: 'wav', voiceRef: { kind: 'preset_voice_id', presetVoiceId: voice.voiceId }, scenarioId: crypto.randomUUID(), surfaceId: 'odd-bureau-witness',
    signal, abortReason: 'player-stopped-voice',
  });
  signal.throwIfAborted();
  if (!result.ok) {
    const error = result.error;
    const reason = error && typeof error === 'object' && 'reasonCode' in error ? String(error.reasonCode) : '';
    throw new Error(reason === 'AI_LOCAL_EXECUTION_LOAD_FAILED'
      ? t("语音模型没有成功载入。请在 Nimi 中检查语音能力的模型和运行环境，准备好后再试；你仍可继续阅读。")
      : t("这个角色暂时发不出声音。可继续阅读证词；在 Nimi 配置语音合成后再试。"), { cause: error });
  }
  const artifact = result.output.firstArtifact;
  if (!artifact?.artifactId) throw new Error(t("没有收到角色的声音文件，请重试。"));
  const audio = await scope.client.ai.artifacts.read(artifact.artifactId);
  signal.throwIfAborted();
  return URL.createObjectURL(new Blob([new Uint8Array(audio.bytes)], { type: audio.mimeType }));
}

// App-owned game progress is stored through Nimi's admitted App storage, not browser storage.
export async function savePhoto(scope: NimiAppScope, session: Session, photo: Photo, signal?: AbortSignal): Promise<Session> {
  const guard = signal ? AbortSignal.any([scope.signal, signal]) : scope.signal;
  guard.throwIfAborted();
  const photoPath = `cases/${session.id}.jpg`;
  await scope.client.storage.assets.write({ relativePath: photoPath, body: photo.blob, mediaType: 'image/jpeg' });
  guard.throwIfAborted();
  return { ...session, photoPath };
}
export async function saveSession(scope: NimiAppScope, session: Session, signal?: AbortSignal): Promise<void> {
  const guard = signal ? AbortSignal.any([scope.signal, signal]) : scope.signal;
  guard.throwIfAborted();
  await scope.client.storage.writeJson('current-case.json', JSON.parse(JSON.stringify(session)) as JsonValue);
  guard.throwIfAborted();
}
export async function restoreSession(scope: NimiAppScope, signal?: AbortSignal): Promise<{ session: Session; photo: Photo } | null> {
  const guard = signal ? AbortSignal.any([scope.signal, signal]) : scope.signal;
  const document = await readSavedDocument(scope, 'current-case.json', guard);
  if (document.value === null) return null;
  const session = parseSession(document.value);
  if (session.language !== language) return null;
  const blob = await readNimiAppAssetBlob(scope.client.storage.assets, session.photoPath, guard);
  const photo = { ...await photoFromFile(blob, session.photoName), source: session.photoSource };
  if (guard.aborted) { URL.revokeObjectURL(photo.url); guard.throwIfAborted(); }
  inventories.set(photo.blob, session.props);
  return { session, photo };
}

export function errorMessage(error: unknown): string {
  const reason = typeof error === 'object' && error !== null && 'reasonCode' in error ? String(error.reasonCode) : '';
  if (reason === 'ai-local-configuration-not-configured') return t("本机 AI 的运行环境还没有准备好。请在 Nimi 的 Runtime → 环境中准备对应能力的运行环境，然后回来重新开案。");
  if (reason === 'ai-config-not-found' || reason === 'ai-config-invalid') return t("请用侧边的 Nimi 按钮检查这一步需要的模型，然后重试。");
  if (reason === 'ai-execution-interrupted') return t("Nimi 在本次操作中重新启动了。照片还在，你可以重新开案。");
  if (error instanceof Error) return error.message;
  return t("这次操作没有完成，请重试。");
}

/** Both carriers return their owning storage error; a missing save is an empty library. */
export async function readSavedDocument(scope: NimiAppScope, path: string, signal?: AbortSignal) {
  const guard = signal ? AbortSignal.any([scope.signal, signal]) : scope.signal;
  guard.throwIfAborted();
  try {
    const document = await scope.client.storage.readJson(path);
    guard.throwIfAborted();
    return document;
  } catch (error) {
    guard.throwIfAborted();
    if (isNimiStorageNotFoundError(error)) return { value: null };
    throw error;
  }
}
