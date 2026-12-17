import { defineAuth, defineFunction } from '@aws-amplify/backend';
import { configuredCampusDomain } from '@winter/core';

export const campusDomain = configuredCampusDomain(process.env.CAMPUS_DOMAIN);
const preSignUp = defineFunction({
  name: 'require-campus-email',
  entry: './pre-sign-up.ts',
  environment: { CAMPUS_DOMAIN: campusDomain },
});

export const auth = defineAuth({ loginWith: { email: true }, triggers: { preSignUp } });
