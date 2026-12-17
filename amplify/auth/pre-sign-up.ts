import type { PreSignUpTriggerHandler } from 'aws-lambda';
import { campusEmail } from '@winter/core';

export const handler: PreSignUpTriggerHandler = async event => {
  if (!campusEmail(event.request.userAttributes.email, process.env.CAMPUS_DOMAIN ?? '')) {
    throw new Error('Use an email address from the configured campus domain.');
  }
  return event;
};
