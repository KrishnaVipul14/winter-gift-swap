export const budgetTiers = [300, 500, 1000, 1500] as const;
export type Budget = typeof budgetTiers[number];
export type GiftMode = 'wishlist' | 'discussed' | 'surprise';
export type Report = 'met' | 'no-show' | 'issue';
export type WishlistItem = { title: string; description: string };
export type Wishlist = { alias: string; tags: string[]; items: WishlistItem[]; budget: Budget };
export type Profile = Wishlist & { id: string };
export type Card = Profile & { confirmed: number };
export type Choice = { mode: GiftMode; itemIndex?: number };
export type Message = { id: string; from: string; text: string; at: string };
export type Pair = {
  id: string;
  members: [string, string];
  version: number;
  votes: Record<string, 'like' | 'pass'>;
  match?: { profiles: [Profile, Profile]; budget: Budget };
  locks: Record<string, Choice>;
  committedAt?: string;
  reports: Record<string, Report>;
  result?: 'confirmed' | 'disputed';
};
export type Swap = {
  id: string;
  peer: Profile;
  own: Profile;
  budget: Budget;
  myLock?: Choice;
  peerLocked: boolean;
  committedAt?: string;
  myReport?: Report;
  checkInDue: boolean;
  result?: Pair['result'];
};

export type Operations = {
  dashboard: { input: undefined; output: { profile: Profile | null; cards: Card[]; swaps: Swap[]; confirmed: number } };
  saveWishlist: { input: Wishlist; output: Profile };
  swipe: { input: { peer: string; direction: 'like' | 'pass' }; output: Swap | null };
  thread: { input: { pair: string; cursor?: string }; output: { swap: Swap; messages: Message[]; next?: string } };
  sendMessage: { input: { pair: string; text: string }; output: Message };
  lock: { input: { pair: string; choice?: Choice }; output: Swap };
  checkIn: { input: { pair: string; report: Report }; output: Swap };
};
export type Operation = keyof Operations;
export type Input<K extends Operation> = Operations[K]['input'];
export type Output<K extends Operation> = Operations[K]['output'];
export const operationNames = ['dashboard', 'saveWishlist', 'swipe', 'thread', 'sendMessage', 'lock', 'checkIn'] as const satisfies readonly Operation[];

export function campusEmail(email: unknown, domain: string): boolean {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+$/.test(email)
    && email.split('@')[1].toLowerCase() === domain.trim().toLowerCase();
}

export function configuredCampusDomain(value?: string): string {
  const domain = (value ?? '').trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain)) {
    throw new Error('Set CAMPUS_DOMAIN to a campus email domain, such as students.example.edu.');
  }
  return domain;
}

export interface Store {
  getProfile(campus: string, id: string): Promise<Profile | undefined>;
  listProfiles(campus: string): Promise<Profile[]>;
  saveProfile(campus: string, profile: Profile): Promise<void>;
  getPair(campus: string, id: string): Promise<Pair | undefined>;
  listPairs(campus: string, id: string): Promise<Pair[]>;
  putPair(campus: string, pair: Pair, previous?: Pair): Promise<boolean>;
  reliabilityScores(campus: string): Promise<Map<string, number>>;
  messages(campus: string, pair: string, cursor?: string): Promise<{ messages: Message[]; next?: string }>;
  addMessage(campus: string, pair: string, message: Message): Promise<void>;
}

export class RuleError extends Error {}

function requireRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RuleError(message);
}

function clean(value: unknown, min: number, max: number, label: string): string {
  requireRule(typeof value === 'string', `Enter ${label}.`);
  const result = value.trim();
  requireRule(result.length >= min && result.length <= max, `${label} must be ${min}–${max} characters.`);
  return result;
}

function validateWishlist(input: Wishlist, id: string): Profile {
  requireRule(input && budgetTiers.includes(input.budget), 'Choose an INR budget tier.');
  requireRule(Array.isArray(input.items) && input.items.length >= 3 && input.items.length <= 4, 'Add 3 or 4 wishlist items.');
  requireRule(Array.isArray(input.tags) && input.tags.length <= 8, 'Use at most 8 interest tags.');
  const tags = [...new Set(input.tags.map(tag => clean(tag, 1, 24, 'Interest tag').toLowerCase()))];
  const items = input.items.map(item => ({
    title: clean(item?.title, 2, 60, 'Gift name'),
    description: clean(item?.description, 3, 240, 'Gift description'),
  }));
  requireRule(new Set(items.map(item => item.title.toLowerCase())).size === items.length, 'Give each wishlist item a different name.');
  return { id, budget: input.budget, alias: clean(input.alias, 2, 28, 'Nickname'), tags, items };
}

function view(pair: Pair, actor: string): Swap {
  requireRule(pair.match && pair.members.includes(actor), 'Swap unavailable.');
  const [own, peer] = pair.match.profiles[0].id === actor ? pair.match.profiles : [...pair.match.profiles].reverse();
  const myReport = pair.reports[actor];
  const reminderDelay = 24 * 60 * 60 * 1000;
  const checkInDue = Boolean(pair.committedAt && !myReport && !pair.result
    && Date.now() - Date.parse(pair.committedAt) >= reminderDelay);
  return {
    id: pair.id, own, peer, budget: pair.match.budget, myLock: pair.locks[actor],
    peerLocked: Boolean(pair.locks[peer.id]), committedAt: pair.committedAt,
    myReport, checkInDue, result: pair.result,
  };
}

export class SwapService {
  constructor(private store: Store, private campus: string, private actor: string) {}

  async execute<K extends Operation>(operation: K, input: Input<K>): Promise<Output<K>> {
    const actions: { [P in Operation]: (args: Input<P>) => Promise<Output<P>> } = {
      dashboard: () => this.dashboard(),
      saveWishlist: args => this.saveWishlist(args),
      swipe: args => this.swipe(args),
      thread: args => this.thread(args),
      sendMessage: args => this.sendMessage(args),
      lock: args => this.lock(args),
      checkIn: args => this.checkIn(args),
    };
    return actions[operation](input);
  }

  private async dashboard(): Promise<Output<'dashboard'>> {
    const profile = await this.store.getProfile(this.campus, this.actor);
    if (!profile) return { profile: null, cards: [], swaps: [], confirmed: 0 };
    const [profiles, pairs, scores] = await Promise.all([
      this.store.listProfiles(this.campus), this.store.listPairs(this.campus, this.actor),
      this.store.reliabilityScores(this.campus),
    ]);
    const actedOn = new Set(pairs.filter(pair => pair.votes[this.actor] || pair.match).map(pair => pair.members.find(id => id !== this.actor)));
    const interests = new Set(profile.tags);
    const cards = profiles
      .filter(candidate => candidate.id !== this.actor && candidate.budget === profile.budget && !actedOn.has(candidate.id))
      .map(({ id, alias, budget, tags, items }) => ({
        card: { id, alias, budget, tags, items, confirmed: scores.get(id) ?? 0 },
        sharedInterests: tags.filter(tag => interests.has(tag)).length,
      }))
      .sort((a, b) => b.sharedInterests - a.sharedInterests || a.card.id.localeCompare(b.card.id))
      .map(({ card }) => card);
    return {
      profile, confirmed: scores.get(this.actor) ?? 0,
      cards,
      swaps: pairs.filter(pair => pair.match).map(pair => view(pair, this.actor)),
    };
  }

  private async saveWishlist(input: Wishlist) {
    const profile = validateWishlist(input, this.actor);
    await this.store.saveProfile(this.campus, profile);
    return profile;
  }

  private async update(id: string, change: (previous?: Pair) => Pair | Promise<Pair>): Promise<Pair> {
    for (let attempt = 0; attempt < 7; attempt++) {
      const previous = await this.store.getPair(this.campus, id);
      const next = await change(previous);
      if (next === previous || await this.store.putPair(this.campus, { ...next, version: (previous?.version ?? 0) + 1 }, previous)) return next;
      await new Promise(resolve => setTimeout(resolve, 10 * (attempt + 1) + Math.random() * 15));
    }
    throw new RuleError('The swap changed at the same time. Try again.');
  }

  private async swipe(input: Input<'swipe'>) {
    requireRule(input && typeof input.peer === 'string' && /^[\w-]{1,80}$/.test(input.peer)
      && input.peer !== this.actor && (input.direction === 'like' || input.direction === 'pass'), 'Choose a campus card to like or pass.');
    const members = [this.actor, input.peer].sort() as Pair['members'];
    const id = members.join(':');
    const pair = await this.update(id, async previous => {
      if (previous?.votes[this.actor]) {
        requireRule(previous.votes[this.actor] === input.direction, 'You already swiped on this card.');
        return previous;
      }
      const [first, second] = await Promise.all(members.map(member => this.store.getProfile(this.campus, member)));
      requireRule(first && second && first.budget === second.budget, 'This card is no longer available at your budget.');
      const next: Pair = previous ?? { id, members, version: 0, votes: {}, locks: {}, reports: {} };
      const votes = { ...next.votes, [this.actor]: input.direction };
      const match = members.every(member => votes[member] === 'like')
        ? { profiles: [first, second] as [Profile, Profile], budget: first.budget } : undefined;
      return { ...next, votes, match };
    });
    return pair.match ? view(pair, this.actor) : null;
  }

  private async thread(input: Input<'thread'>) {
    const swap = await this.getSwap(input?.pair);
    requireRule(input.cursor === undefined || /^[\w:.-]{1,100}$/.test(input.cursor), 'Invalid chat cursor.');
    return { swap, ...await this.store.messages(this.campus, swap.id, input.cursor) };
  }

  private async sendMessage(input: Input<'sendMessage'>) {
    const swap = await this.getSwap(input?.pair);
    const text = clean(input.text, 1, 1000, 'Message');
    const at = new Date().toISOString();
    const message = { id: `${at}:${crypto.randomUUID()}`, from: this.actor, text, at };
    await this.store.addMessage(this.campus, swap.id, message);
    return message;
  }

  private async getSwap(id: string) {
    this.requirePairId(id);
    const pair = await this.store.getPair(this.campus, id);
    requireRule(pair, 'Swap unavailable.');
    return view(pair, this.actor);
  }

  private requirePairId(id: string) {
    requireRule(typeof id === 'string' && /^[\w-]{1,80}:[\w-]{1,80}$/.test(id)
      && id.split(':').includes(this.actor), 'Swap unavailable.');
  }

  private async lock(input: Input<'lock'>) {
    this.requirePairId(input?.pair);
    const pair = await this.update(input.pair, previous => {
      requireRule(previous, 'Swap unavailable.');
      const swap = view(previous, this.actor);
      if (swap.myLock) {
        requireRule(input.choice?.mode === swap.myLock.mode && input.choice?.itemIndex === swap.myLock.itemIndex, 'Your gift is already locked.');
        return previous;
      }
      const choice = input.choice;
      requireRule(choice && ['wishlist', 'discussed', 'surprise'].includes(choice.mode), 'Pick a gift approach before locking.');
      if (choice.mode === 'wishlist') {
        requireRule(typeof choice.itemIndex === 'number' && Number.isInteger(choice.itemIndex)
          && choice.itemIndex >= 0 && choice.itemIndex < swap.peer.items.length, 'Choose a gift from their pinned wishlist.');
      }
      const locks = { ...previous.locks, [this.actor]: choice.mode === 'wishlist' ? { mode: choice.mode, itemIndex: choice.itemIndex } : { mode: choice.mode } };
      return { ...previous, locks, committedAt: swap.peerLocked ? new Date().toISOString() : undefined };
    });
    return view(pair, this.actor);
  }

  private async checkIn(input: Input<'checkIn'>) {
    this.requirePairId(input?.pair);
    requireRule(input.report === 'met' || input.report === 'no-show' || input.report === 'issue', 'Choose a check-in answer.');
    const pair = await this.update(input.pair, previous => {
      requireRule(previous, 'Swap unavailable.');
      const swap = view(previous, this.actor);
      requireRule(swap.committedAt, 'Both participants must lock before checking in.');
      if (swap.myReport) {
        requireRule(swap.myReport === input.report, 'Your private check-in is already recorded.');
        return previous;
      }
      const reports = { ...previous.reports, [this.actor]: input.report };
      const bothReported = previous.members.every(member => reports[member]);
      const result = bothReported ? previous.members.every(member => reports[member] === 'met') ? 'confirmed' : 'disputed' : undefined;
      return { ...previous, reports, result };
    });
    return view(pair, this.actor);
  }
}
