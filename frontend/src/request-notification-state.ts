import type { WishlistRequests } from '../../backend/src/contracts';

export type SeenRequests = { incoming: string[]; accepted: string[] };
export type RequestNotice = { type: 'incoming' | 'accepted'; count: number; title: string; description: string; href: string; action: string };

export function parseSeenRequests(value: string | null): SeenRequests {
  try {
    const parsed = JSON.parse(value ?? 'null');
    if (parsed && Array.isArray(parsed.incoming) && Array.isArray(parsed.accepted)) return {
      incoming: parsed.incoming.filter((id: unknown): id is string => typeof id === 'string'),
      accepted: parsed.accepted.filter((id: unknown): id is string => typeof id === 'string'),
    };
  } catch { /* A missing or damaged browser cache starts a new notification history. */ }
  return { incoming: [], accepted: [] };
}

export function requestNotices(requests: WishlistRequests, seen: SeenRequests) {
  const incoming = new Set(seen.incoming);
  const accepted = new Set(seen.accepted);
  const received = requests.incoming.filter(row => !row.peer.isDemo && !incoming.has(row.userId));
  const replies = requests.outgoing.filter(row => !row.peer.isDemo && row.status === 'ACCEPTED' &&
    row.initiatedByYou !== false && row.matchId && !accepted.has(row.matchId));
  received.forEach(row => incoming.add(row.userId));
  replies.forEach(row => accepted.add(row.matchId!));
  const notices: RequestNotice[] = [];
  if (received.length) notices.push({ type: 'incoming', count: received.length,
    title: received.length === 1 ? 'New wishlist request' : `${received.length} new wishlist requests`,
    description: received.length === 1 ? `Someone wants to exchange gifts. Their wishlist includes ${received[0].peer.wishlist[0]?.name ?? 'campus gifts'}.` : 'People want to exchange gifts with you.',
    href: '/wishlist/requests', action: 'View requests' });
  if (replies.length) notices.push({ type: 'accepted', count: replies.length,
    title: replies.length === 1 ? 'Your request was accepted!' : `${replies.length} requests accepted!`,
    description: 'Your private DM is ready. Say hello and plan your exchange.',
    href: replies.length === 1 ? '/chat/' + replies[0].matchId : '/matches', action: replies.length === 1 ? 'Open DM' : 'View matches' });
  return { notices, seen: { incoming: [...incoming], accepted: [...accepted] } };
}

export function mergeNotices(current: RequestNotice[], added: RequestNotice[]) {
  const result = [...current];
  for (const notice of added) {
    const index = result.findIndex(item => item.type === notice.type);
    if (index < 0) { result.push(notice); continue; }
    const count = result[index].count + notice.count;
    result[index] = { ...notice, count,
      title: notice.type === 'incoming' ? `${count} new wishlist requests` : `${count} requests accepted!`,
      description: notice.type === 'incoming' ? 'People want to exchange gifts with you.' : notice.description,
      href: notice.type === 'incoming' ? '/wishlist/requests' : '/matches',
      action: notice.type === 'incoming' ? 'View requests' : 'View matches' };
  }
  return result;
}
