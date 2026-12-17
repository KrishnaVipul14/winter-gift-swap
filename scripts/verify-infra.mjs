import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const output = await mkdtemp(join(tmpdir(), 'winter-infra-'));
process.env.CDK_OUTDIR = output;
process.env.CAMPUS_DOMAIN = 'students.example.edu';
process.env.AWS_EC2_METADATA_DISABLED = 'true';
process.env.CDK_CONTEXT_JSON = JSON.stringify({
  'amplify-backend-name': 'main',
  'amplify-backend-namespace': 'd0000000000000',
  'amplify-backend-type': 'branch',
});

try {
  await import('../amplify/backend.ts');
  process.emit('message', 'amplifySynth');

  const templates = (await readdir(output)).filter(name => name.endsWith('.template.json'));
  const resources = (await Promise.all(templates.map(async name =>
    Object.values(JSON.parse(await readFile(join(output, name), 'utf8')).Resources)))).flat();
  const byType = type => resources.filter(resource => resource.Type === type);
  const [pool] = byType('AWS::Cognito::UserPool');
  assert.deepEqual(pool.Properties.AutoVerifiedAttributes, ['email']);
  assert.ok(pool.Properties.LambdaConfig.PreSignUp);
  const [appSync] = byType('AWS::AppSync::GraphQLApi');
  assert.equal(appSync.Properties.AuthenticationType, 'AMAZON_COGNITO_USER_POOLS');
  assert.deepEqual(byType('AWS::AppSync::Resolver').map(resource => resource.Properties.FieldName).sort(),
    ['swapCommand', 'swapDashboard', 'swapThread']);
  const [table] = byType('AWS::DynamoDB::Table');
  assert.equal(table.DeletionPolicy, 'Retain');
  assert.equal(table.Properties.PointInTimeRecoverySpecification.PointInTimeRecoveryEnabled, true);
  const policy = byType('AWS::IAM::Policy').flatMap(resource => resource.Properties.PolicyDocument.Statement);
  assert.ok(policy.some(statement => statement.Action?.includes('dynamodb:ConditionCheckItem')));
  console.log('Offline synthesis verified Cognito, AppSync, Lambda IAM and DynamoDB resources.');
} finally {
  await rm(output, { recursive: true, force: true });
}
