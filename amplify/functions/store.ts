import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { NativeAttributeValue, TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import type { Message, Pair, Profile, Store } from '@winter/core';

type Row = Record<string, NativeAttributeValue>;
type Transaction = NonNullable<TransactWriteCommandInput['TransactItems']>;
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

export class DynamoStore implements Store {
  constructor(private table: string) {}

  private async get<T>(pk: string, sk: string): Promise<T | undefined> {
    const result = await db.send(new GetCommand({ TableName: this.table, Key: { pk, sk }, ConsistentRead: true }));
    return result.Item?.data as T | undefined;
  }

  private async list(pk: string, prefix: string): Promise<Row[]> {
    const rows: Row[] = [];
    let cursor: Row | undefined;
    do {
      const page = await db.send(new QueryCommand({
        TableName: this.table, ConsistentRead: true,
        KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
        ExpressionAttributeValues: { ':pk': pk, ':prefix': prefix },
        ExclusiveStartKey: cursor,
      }));
      rows.push(...(page.Items ?? []));
      cursor = page.LastEvaluatedKey;
    } while (cursor);
    return rows;
  }

  getProfile(campus: string, id: string) {
    return this.get<Profile>(`CAMPUS#${campus}`, `PROFILE#${id}`);
  }

  async listProfiles(campus: string) {
    return (await this.list(`CAMPUS#${campus}`, 'PROFILE#')).map(row => row.data as Profile);
  }

  async saveProfile(campus: string, profile: Profile) {
    await db.send(new PutCommand({ TableName: this.table, Item: { pk: `CAMPUS#${campus}`, sk: `PROFILE#${profile.id}`, data: profile } }));
  }

  getPair(campus: string, id: string) {
    return this.get<Pair>(`PAIR#${campus}#${id}`, 'STATE');
  }

  async listPairs(campus: string, actor: string) {
    const links = await this.list(`MEMBER#${campus}#${actor}`, 'PAIR#');
    // Bound concurrent reads on accounts with a long swipe history.
    const pairs: Pair[] = [];
    for (let index = 0; index < links.length; index += 25) {
      const page = await Promise.all(links.slice(index, index + 25).map(link => this.getPair(campus, link.data as string)));
      pairs.push(...page.filter((pair): pair is Pair => Boolean(pair)));
    }
    return pairs;
  }

  async putPair(campus: string, pair: Pair, previous?: Pair) {
    const items: Transaction = [{
      Put: {
        TableName: this.table, Item: { pk: `PAIR#${campus}#${pair.id}`, sk: 'STATE', version: pair.version, data: pair },
        ConditionExpression: previous ? 'version = :version' : 'attribute_not_exists(pk)',
        ExpressionAttributeValues: previous ? { ':version': previous.version } : undefined,
      },
    }];
    if (!previous) {
      for (const member of pair.members) items.push({ Put: {
        TableName: this.table, Item: { pk: `MEMBER#${campus}#${member}`, sk: `PAIR#${pair.id}`, data: pair.id },
      } });
    }
    if (pair.match && !previous?.match) {
      for (const profile of pair.match.profiles) items.push({ ConditionCheck: {
        TableName: this.table, Key: { pk: `CAMPUS#${campus}`, sk: `PROFILE#${profile.id}` },
        ConditionExpression: '#profile = :snapshot', ExpressionAttributeNames: { '#profile': 'data' },
        ExpressionAttributeValues: { ':snapshot': profile },
      } });
    }
    if (pair.result === 'confirmed' && previous?.result !== 'confirmed') {
      for (const member of pair.members) items.push({ Update: {
        TableName: this.table, Key: { pk: `CAMPUS#${campus}`, sk: `SCORE#${member}` },
        UpdateExpression: 'ADD #score :one', ExpressionAttributeNames: { '#score': 'data' },
        ExpressionAttributeValues: { ':one': 1 },
      } });
    }
    try {
      await db.send(new TransactWriteCommand({ TransactItems: items }));
      return true;
    } catch (error) {
      if (error instanceof Error && error.name === 'TransactionCanceledException') {
        const codes = (error as Error & { CancellationReasons?: { Code?: string }[] }).CancellationReasons;
        if (codes?.some(reason => reason.Code === 'ConditionalCheckFailed' || reason.Code === 'TransactionConflict')) return false;
      }
      throw error;
    }
  }

  async reliabilityScores(campus: string) {
    const rows = await this.list(`CAMPUS#${campus}`, 'SCORE#');
    return new Map(rows.map(row => [String(row.sk).slice('SCORE#'.length), Number(row.data)]));
  }

  async messages(campus: string, pair: string, cursor?: string) {
    const pk = `PAIR#${campus}#${pair}`;
    const page = await db.send(new QueryCommand({
      TableName: this.table, ConsistentRead: true, Limit: 50, ScanIndexForward: false,
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
      ExpressionAttributeValues: { ':pk': pk, ':prefix': 'MSG#' },
      ExclusiveStartKey: cursor ? { pk, sk: `MSG#${cursor}` } : undefined,
    }));
    return { messages: (page.Items ?? []).map(row => row.data as Message).reverse(),
      next: (page.LastEvaluatedKey?.sk as string | undefined)?.slice('MSG#'.length) };
  }

  async addMessage(campus: string, pair: string, message: Message) {
    await db.send(new PutCommand({ TableName: this.table,
      Item: { pk: `PAIR#${campus}#${pair}`, sk: `MSG#${message.id}`, data: message },
      ConditionExpression: 'attribute_not_exists(pk)',
    }));
  }
}
