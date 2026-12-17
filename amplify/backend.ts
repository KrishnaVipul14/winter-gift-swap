import { defineBackend } from '@aws-amplify/backend';
import { RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { auth, campusDomain } from './auth/resource';
import { data } from './data/resource';
import { swapResolver } from './functions/resource';

const backend = defineBackend({ auth, data, swapResolver });
const storage = backend.createStack('SwapStorage');
const table = new Table(storage, 'SwapRecords', {
  partitionKey: { name: 'pk', type: AttributeType.STRING },
  sortKey: { name: 'sk', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
  removalPolicy: RemovalPolicy.RETAIN,
});

table.grant(backend.swapResolver.resources.lambda,
  'dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:Query', 'dynamodb:UpdateItem', 'dynamodb:ConditionCheckItem');
backend.swapResolver.addEnvironment('SWAP_TABLE', table.tableName);
backend.addOutput({ custom: { campus_domain: campusDomain } });
