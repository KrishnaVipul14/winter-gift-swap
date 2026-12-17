import { SFNClient, StartExecutionCommand, StopExecutionCommand } from '@aws-sdk/client-sfn';
import { getLock, isConditional, lockOutcome, resolveLock, saveExecution } from './store';

const sfn = new SFNClient({});

export async function startWorkflow(lockId: string) {
  const stateMachineArn = process.env.STATE_MACHINE_ARN;
  if (!stateMachineArn) return;
  const lock = await getLock(lockId);
  if (!lock || lock.status !== 'LOCKED' || lock.executionArn) return;
  const name = 'swap-' + lockId;
  const executionArn = stateMachineArn.replace(':stateMachine:', ':execution:') + ':' + name;
  try {
    await sfn.send(new StartExecutionCommand({ stateMachineArn, name,
      input: JSON.stringify({ lockId, matchId: lock.matchId, evaluateAt: lock.evaluateAt }),
    }));
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'ExecutionAlreadyExists') throw error;
  }
  try {
    await saveExecution(lock, executionArn);
  } catch (error) {
    if (!isConditional(error)) throw error;
    const current = await getLock(lockId);
    if (current?.status === 'CANCELLED') await stopWorkflow(executionArn);
  }
}

export async function stopWorkflow(executionArn?: string) {
  if (!executionArn) return;
  try { await sfn.send(new StopExecutionCommand({ executionArn })); }
  catch (error) {
    if (!(error instanceof Error) || !['ExecutionDoesNotExist', 'ExecutionNotRunning'].includes(error.name)) throw error;
  }
}

export async function handler(event: { action: 'evaluate' | 'apply' | 'finalize'; lockId: string; matchId: string }) {
  const lock = await getLock(event.lockId);
  if (!lock || lock.matchId !== event.matchId || lock.status === 'CANCELLED') return { outcome: 'CANCELLED' };
  if (event.action === 'apply') {
    const resolved = await resolveLock(lock.lockId);
    return { outcome: resolved?.outcome ?? 'CANCELLED' };
  }
  return { outcome: lock.outcome ?? lockOutcome(lock) };
}
