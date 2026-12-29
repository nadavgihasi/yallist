import type { TripSummary } from '@/state/types';

/**
 * Who to offer the invite to: the active members of the trip this one started from who aren't in
 * it yet. Undefined if there are none, or that trip isn't among mine any more.
 */
export function lastGroup(
  { trip, members }: { trip: { startedFrom?: string }; members: { userId: string }[] },
  trips: Pick<TripSummary, 'trip' | 'members'>[],
  me: string,
): { name: string; members: TripSummary['members'] } | undefined {
  const source = trips.find((t) => t.trip.id === trip.startedFrom);
  if (!source) return undefined;
  // Anyone on the new trip's list, whatever their status: they've already had the link.
  const here = new Set([me, ...members.map((m) => m.userId)]);
  const rest = source.members.filter((m) => m.status === 'active' && !here.has(m.userId));
  return rest.length > 0 ? { name: source.trip.name, members: rest } : undefined;
}
