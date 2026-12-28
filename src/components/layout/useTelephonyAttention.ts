import { useLiveCalls, usePendingApprovals } from '@/lib/api/voice';

/**
 * Someone is on the line, or a call waits for a decision. Both lists are
 * polled for the whole app already (VoiceApprovalHost), so asking here costs
 * no further requests.
 */
export function useTelephonyAttention(): boolean {
  const { calls } = useLiveCalls();
  const { approvals } = usePendingApprovals();
  return (calls?.length ?? 0) > 0 || approvals.length > 0;
}
