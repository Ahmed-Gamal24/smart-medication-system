import type { Adherence, Occurrence } from '../core/types';
import { useResource } from './useResource';

export function useDoseSummary(patientId: string | null, from: string, to: string) {
  const query = `?patientId=${patientId}&from=${from}&to=${to}`;
  // Planning happens before summary reads. Do not calculate totals from this capped list.
  const plan = useResource<Occurrence[]>(patientId ? '/api/dose-occurrences' + query : null);
  const summary = useResource<Adherence>(
    patientId && plan.data ? '/api/adherence-summary' + query : null,
    plan.revision,
  );
  return {
    ...summary,
    loading: plan.loading || summary.loading,
    error: plan.error || summary.error,
    revision: plan.revision,
    reload: plan.reload,
  };
}
