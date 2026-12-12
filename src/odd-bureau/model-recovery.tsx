import { useEffect, useState } from 'react';
import { getNimiShell, type NimiShellEvents } from '@nimiplatform/app-shell';
import { Button } from '@nimiplatform/kit/ui';
import { t } from './i18n.js';
import { ModelRequired, errorMessage } from './nimi.js';

function ModelRecovery({ problem }: { problem: ModelRequired }) {
  const { slotId } = problem;
  const [updated, setUpdated] = useState(false);
  useEffect(() => {
    const shell = getNimiShell();
    if (!shell) return;
    setUpdated(false);
    const changed = ({ detail }: NimiShellEvents['nimi:slot-change']) => {
      if (detail.slotId === slotId) {
        setUpdated(['local-configured', 'cloud-configured', 'external-configured'].includes(detail.slot.posture));
      }
    };
    shell.addEventListener('nimi:slot-change', changed);
    return () => shell.removeEventListener('nimi:slot-change', changed);
  }, [problem, slotId]);

  return <>
    {updated ? t("模型设置已更新，可以重试了。") : problem.message}{' '}
    <Button type="button" size="sm" tone="secondary" onClick={() => getNimiShell()?.openCenter({ section: 'models', slotId })}>
      {slotId === 'voice' ? t("检查声音") : t("选择模型")}
    </Button>
  </>;
}

export function describeProblem(error: unknown) {
  return error instanceof ModelRequired ? <ModelRecovery problem={error} /> : errorMessage(error);
}
