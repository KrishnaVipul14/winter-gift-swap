import type { AppSyncIdentityCognito, AppSyncResolverHandler } from 'aws-lambda';
import { campusEmail, operationNames, RuleError, SwapService, type Operation } from '@winter/core';
import { DynamoStore } from './store';

type Args = { operation?: string; input?: string };

export const handler: AppSyncResolverHandler<Args, string> = async event => {
  const identity = event.identity as AppSyncIdentityCognito | null;
  const domain = process.env.CAMPUS_DOMAIN ?? '';
  const verified = identity?.claims?.email_verified;
  if (!identity?.sub || (verified !== true && verified !== 'true') || !campusEmail(identity.claims.email, domain)) {
    throw new Error('A verified campus email is required.');
  }

  const field = event.info.fieldName;
  const command = event.arguments.operation;
  const service = new SwapService(new DynamoStore(process.env.SWAP_TABLE!), domain, identity.sub);
  try {
    if (field === 'swapDashboard') return JSON.stringify({ value: await service.execute('dashboard', undefined) });
    const input = JSON.parse(event.arguments.input ?? 'null');
    if (field === 'swapThread') return JSON.stringify({ value: await service.execute('thread', input) });
    const allowed = operationNames.filter(name => name !== 'dashboard' && name !== 'thread');
    if (field !== 'swapCommand' || !allowed.includes(command as typeof allowed[number])) throw new RuleError('Unknown swap action.');
    return JSON.stringify({ value: await service.execute(command as Operation, input) });
  } catch (error) {
    if (error instanceof RuleError || error instanceof SyntaxError) {
      return JSON.stringify({ error: error instanceof RuleError ? error.message : 'Invalid request.' });
    }
    throw new Error('The swap service is temporarily unavailable.');
  }
};
