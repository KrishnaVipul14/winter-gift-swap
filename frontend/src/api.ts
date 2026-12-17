import { Amplify } from 'aws-amplify';
import { fetchAuthSession } from 'aws-amplify/auth';

const base = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
const userPoolId = import.meta.env.VITE_USER_POOL_ID;
const userPoolClientId = import.meta.env.VITE_USER_POOL_CLIENT_ID;
export const configured = Boolean(base && userPoolId && userPoolClientId);
if (configured) Amplify.configure({ Auth: { Cognito: { userPoolId, userPoolClientId } } });

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const token = (await fetchAuthSession()).tokens?.idToken?.toString();
  if (!token) throw new ApiError(401, 'Sign in with your verified campus email.');
  const result = await fetch(base + path, {
    method, signal, headers: { authorization: `Bearer ${token}`, ...(body !== undefined && { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await result.json();
  if (!result.ok) {
    const detail = payload.error?.code === 'OUT_OF_RANGE' && typeof payload.distanceMeters === 'number'
      ? ` You’re about ${payload.distanceMeters} m from ${payload.spotName}.` : '';
    throw new ApiError(result.status, (payload.error?.message ?? 'The swap service is unavailable.') + detail);
  }
  return payload as T;
}
