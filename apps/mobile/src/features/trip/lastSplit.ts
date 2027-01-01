import type { Expense, Rides } from '@yallist/domain';

import { he } from '@/i18n/he';

import { sharesOf } from './amountSplit';
import { isCarShares } from './carSplit';

type Joined = { userId: string; status: string; joinedAt?: string };

/**
 * Who shared the last expense I added to this trip, still in it: where a new expense's split
 * starts, as the group usually splits the same way. Undefined when I haven't added one, nobody
 * from it is left, or it was split between everyone in the trip at the time: then a new one is
 * between everyone now, whoever joined since included. With parts, everyone who paid some of it,
 * not just who took the rest. A car's fuel is passed over: the people who
 * share a car may split other things between them too, so it goes by the name as well.
 */
export function lastSplit(
  expenses: readonly Pick<
    Expense,
    'description' | 'createdBy' | 'createdAt' | 'amountAgorot' | 'shares' | 'parts' | 'weights'
  >[],
  me: string,
  members: readonly Joined[],
  rides?: Rides,
): string[] | undefined {
  const isFuel = (e: (typeof expenses)[number]) =>
    e.description === he.addExpense.fuel && isCarShares(sharesOf(e), { rides, members });
  const mine = expenses
    .filter((e) => e.createdBy === me && !isFuel(e))
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
    .at(-1);
  if (!mine) return undefined;
  const shared = sharesOf(mine);
  const active = members.filter((m) => m.status === 'active');
  const { createdAt } = mine;
  const wasIn = (m: Joined) =>
    !m.joinedAt || !createdAt || Date.parse(m.joinedAt) <= Date.parse(createdAt);
  if (active.every((m) => shared.includes(m.userId) || !wasIn(m))) return undefined;
  const shares = shared.filter((id) => active.some((m) => m.userId === id));
  return shares.length > 0 ? shares : undefined;
}
