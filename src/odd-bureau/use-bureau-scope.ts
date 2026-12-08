import { useNimiShell } from '../shell/shell-context.js';

export function useBureauScope() {
  return useNimiShell().scope;
}
