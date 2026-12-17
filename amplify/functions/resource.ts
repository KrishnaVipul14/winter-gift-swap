import { defineFunction } from '@aws-amplify/backend';
import { campusDomain } from '../auth/resource';

export const swapResolver = defineFunction({
  name: 'campus-swap',
  entry: './handler.ts',
  resourceGroupName: 'data',
  environment: { CAMPUS_DOMAIN: campusDomain },
});
