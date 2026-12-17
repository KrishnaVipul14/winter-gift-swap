import { a, defineData, type ClientSchema } from '@aws-amplify/backend';
import { swapResolver } from '../functions/resource';

const schema = a.schema({
  swapDashboard: a.query().returns(a.string().required())
    .authorization(allow => [allow.authenticated()]).handler(a.handler.function(swapResolver)),
  swapThread: a.query().arguments({ input: a.string().required() }).returns(a.string().required())
    .authorization(allow => [allow.authenticated()]).handler(a.handler.function(swapResolver)),
  swapCommand: a.mutation().arguments({ operation: a.string().required(), input: a.string().required() })
    .returns(a.string().required()).authorization(allow => [allow.authenticated()]).handler(a.handler.function(swapResolver)),
});

export type Schema = ClientSchema<typeof schema>;
export const data = defineData({ schema, authorizationModes: { defaultAuthorizationMode: 'userPool' } });
