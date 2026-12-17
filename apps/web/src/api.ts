import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/api';
import { fetchAuthSession } from 'aws-amplify/auth';
import type { Schema } from '../../../amplify/data/resource';
import { SwapService, type Input, type Operation, type Output, type Wishlist } from '@winter/core';
import { MemoryStore, type MemoryState } from '@winter/core/memory';

export type Api = <K extends Operation>(operation: K, input: Input<K>) => Promise<Output<K>>;
const configFiles = import.meta.glob('../../../amplify_outputs.json', { eager: true, import: 'default' });
const outputs = configFiles['../../../amplify_outputs.json'] as (Parameters<typeof Amplify.configure>[0] & {
  custom?: { campus_domain?: string };
}) | undefined;
if (!outputs && import.meta.env.VITE_REQUIRE_AWS === '1') throw new Error('Amplify configuration is missing.');
if (outputs) Amplify.configure(outputs);

export const cloud = Boolean(outputs);
export const campus = outputs?.custom?.campus_domain ?? 'pinewood.example.edu';

export const awsApi: Api = async <K extends Operation>(operation: K, input: Input<K>): Promise<Output<K>> => {
  const token = (await fetchAuthSession()).tokens?.idToken?.toString();
  if (!token) throw new Error('Sign in with your verified campus account.');
  const client = generateClient<Schema>();
  const auth = { authMode: 'userPool' as const, authToken: token };
  const response = operation === 'dashboard' ? await client.queries.swapDashboard(auth)
    : operation === 'thread' ? await client.queries.swapThread({ input: JSON.stringify(input) }, auth)
      : await client.mutations.swapCommand({ operation, input: JSON.stringify(input) }, auth);
  if (response.errors?.length || !response.data) throw new Error(response.errors?.[0]?.message ?? 'The swap service sent an empty response.');
  const payload = JSON.parse(response.data) as { error: string } | { value: Output<K> };
  if ('error' in payload) throw new Error(payload.error);
  return payload.value;
};

export const demoUsers = [
  { id: 'ari', alias: 'Ari', tags: ['bookshops', 'board games', 'chai'], items: [
    { title: 'Pocket notebook', description: 'Unlined paper for doodles and café notes.' },
    { title: 'Cinnamon chai', description: 'Loose leaf, if you can find it.' },
    { title: 'Small card game', description: 'Something quick for the common room.' },
  ] },
  { id: 'mira', alias: 'Mira', tags: ['bookshops', 'tea', 'making things'], items: [
    { title: 'Second-hand mystery novel', description: 'A cosy mystery or anything by Agatha Christie.' },
    { title: 'Ceramic tea cup', description: 'Any small cup with a handle. Blue is my favourite.' },
    { title: 'Washi tape', description: 'A roll with stars, leaves or a simple grid.' },
  ] },
  { id: 'dev', alias: 'Dev', tags: ['sketching', 'badminton', 'indie music'], items: [
    { title: 'Sketching pencil set', description: 'Soft graphite pencils for quick studies.' },
    { title: 'Chocolate', description: 'Dark chocolate with orange or sea salt.' },
    { title: 'Cotton tote', description: 'A plain canvas bag to take to the library.' },
  ] },
] satisfies ({ id: string } & Omit<Wishlist, 'budget'>)[];

const storageKey = 'between-bells-demo-v1';
let demoStore: MemoryStore | undefined;

export function demoApi(actor: string): Api {
  if (!demoStore) {
    const cached = sessionStorage.getItem(storageKey);
    const state: MemoryState = cached ? JSON.parse(cached) : { profiles: {}, pairs: {}, threads: {}, scores: {} };
    if (!cached) {
      for (const user of demoUsers) state.profiles[`${campus}/${user.id}`] = { ...user, budget: 500 };
    }
    demoStore = new MemoryStore(state, () => sessionStorage.setItem(storageKey, JSON.stringify(state)));
  }
  const service = new SwapService(demoStore, campus, actor);
  return (operation, input) => service.execute(operation, input);
}
