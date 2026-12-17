import type { Message, Pair, Profile, Store } from './index';

export type MemoryState = {
  profiles: Record<string, Profile>;
  pairs: Record<string, Pair>;
  threads: Record<string, Message[]>;
  scores: Record<string, number>;
};

export class MemoryStore implements Store {
  constructor(
    readonly state: MemoryState = { profiles: {}, pairs: {}, threads: {}, scores: {} },
    private onChange = () => {},
  ) {}

  async getProfile(campus: string, actor: string) {
    return this.state.profiles[`${campus}/${actor}`];
  }

  async listProfiles(campus: string) {
    return Object.entries(this.state.profiles).filter(([key]) => key.startsWith(`${campus}/`)).map(([, profile]) => profile);
  }

  async saveProfile(campus: string, profile: Profile) {
    this.state.profiles[`${campus}/${profile.id}`] = profile;
    this.onChange();
  }

  async getPair(campus: string, pair: string) {
    return this.state.pairs[`${campus}/${pair}`];
  }

  async listPairs(campus: string, actor: string) {
    return Object.entries(this.state.pairs)
      .filter(([key, pair]) => key.startsWith(`${campus}/`) && pair.members.includes(actor)).map(([, pair]) => pair);
  }

  async putPair(campus: string, pair: Pair, previous?: Pair) {
    const key = `${campus}/${pair.id}`;
    if (this.state.pairs[key]?.version !== previous?.version) return false;
    if (pair.match && !previous?.match && pair.match.profiles.some(profile =>
      this.state.profiles[`${campus}/${profile.id}`] !== profile)) return false;
    this.state.pairs[key] = pair;
    if (pair.result === 'confirmed' && previous?.result !== 'confirmed') {
      for (const member of pair.members) {
        const scoreKey = `${campus}/${member}`;
        this.state.scores[scoreKey] = (this.state.scores[scoreKey] ?? 0) + 1;
      }
    }
    this.onChange();
    return true;
  }

  async reliabilityScores(campus: string) {
    return new Map(Object.entries(this.state.scores)
      .filter(([key]) => key.startsWith(`${campus}/`)).map(([key, score]) => [key.slice(campus.length + 1), score]));
  }

  async messages(campus: string, pair: string, cursor?: string) {
    const older = (this.state.threads[`${campus}/${pair}`] ?? []).filter(message => !cursor || message.id < cursor);
    const messages = older.slice(-50);
    return { messages, next: older.length > 50 ? messages[0].id : undefined };
  }

  async addMessage(campus: string, pair: string, message: Message) {
    const key = `${campus}/${pair}`;
    this.state.threads[key] = [...(this.state.threads[key] ?? []), message].sort((a, b) => a.id.localeCompare(b.id));
    this.onChange();
  }
}
