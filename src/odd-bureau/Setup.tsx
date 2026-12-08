import type { NimiAppScope } from '@nimiplatform/app-shell';
import { Button } from '@nimiplatform/kit/ui';
import type { NimiAIConfigSnapshot } from '@nimiplatform/sdk/ai';
import { ArrowLeft } from 'lucide-react';
import { useNimiShell } from '../shell/shell-context.js';
import { t } from './i18n.js';

export function isConfigured(...snapshots: readonly (NimiAIConfigSnapshot | null | undefined)[]): boolean {
  const selections = snapshots.flatMap((snapshot) => snapshot?.effectiveSelections ?? []);
  return ['vision.locate', 'text.generate'].every((id) =>
    selections.some((entry) => entry.capabilityContract === id && entry.state === 'ready'),
  );
}

export async function readBureauConfigured(scope: NimiAppScope): Promise<boolean> {
  const [vision, main] = await Promise.all([
    scope.client.aiConfig.get({ slotId: 'vision' }).catch(() => null),
    scope.client.aiConfig.get({ slotId: 'main' }).catch(() => null),
  ]);
  return isConfigured(vision, main);
}

export function Setup({ onBack }: { onBack: () => void }) {
  const { scope } = useNimiShell();
  return (
    <main className="setup-page" data-density="regular">
      <Button className="quiet-button" leadingIcon={<ArrowLeft size={16} />} onClick={onBack}>
        {t("回到现场")}
      </Button>
      <h1>{t("给游乐场接通 AI")}</h1>
      <p>{t("这些玩法需要「看见物品」和「创作玩法」两项能力。「让物品开口」可选，稍后也能开启。")}</p>
      <div className="setup-surface">
        {scope ? (
          <div className="setup-slots">
            <div className="setup-slot-row">
              <div className="setup-slot-meta">
                <strong>{t("看见物品")}</strong>
                <p>{t("必需 · 找出照片里的角色和它们的位置")}</p>
              </div>
              <nimi-model-pill slot-id="vision" />
            </div>
            <div className="setup-slot-row">
              <div className="setup-slot-meta">
                <strong>{t("创作玩法")}</strong>
                <p>{t("必需 · 创作器件规则、角色诉求、故事和提议")}</p>
              </div>
              <nimi-model-pill slot-id="main" />
            </div>
            <div className="setup-slot-row">
              <div className="setup-slot-meta">
                <strong>{t("让物品开口")}</strong>
                <p>{t("可选 · 把物品的台词读给你听")}</p>
              </div>
              <nimi-model-pill slot-id="voice" />
            </div>
          </div>
        ) : (
          <p role="status">{t("连接恢复后即可设置模型。")}</p>
        )}
      </div>
    </main>
  );
}
