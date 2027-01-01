import {
  activeMemberIds,
  claimsFor,
  isDone,
  isRunEligible,
  itemStatus,
  owedShares,
  tripGlance,
  type Expense,
  type Item,
  type ListKind,
  type Payment,
} from '@yallist/domain';

import type { AvatarPerson } from '@/components/Avatar';
import { he } from '@/i18n/he';
import { isPending } from '@/state/reducer';
import type { TripData, TripMember } from '@/state/types';

export function initial(name: string): string {
  // By code point: charAt(0) would cut an emoji in half.
  return [...name.trim()][0] ?? '?';
}

export function toAvatar(member: TripMember): AvatarPerson {
  return { initial: initial(member.displayName), color: member.color, photo: member.avatarUrl };
}

/** Everything the trip screens derive from raw trip data, computed once per render. */
export function deriveTrip(data: TripData, me: string) {
  const activeIds = activeMemberIds(data.members);
  const active = data.members.filter((m) => m.status === 'active');
  const memberById = new Map(data.members.map((m) => [m.userId, m]));
  const displayNameOf = (id: string) => memberById.get(id)?.displayName ?? he.unknownPerson;
  /** "אני" for the current user (money rows, chips); use displayNameOf inside third-person phrases. */
  const nameOf = (id: string) => (id === me ? he.me : displayNameOf(id));
  const avatarOf = (id: string): AvatarPerson => {
    const m = memberById.get(id);
    return m ? toAvatar(m) : { initial: '?' };
  };

  const items = [...data.items].sort((a, b) => a.position - b.position);
  // Meals items can be ingredients of: none with an API from before that.
  const meals = (data.meals ?? []).filter((m) => m.takesItems);
  const mealOf = (mealId: string | undefined) => meals.find((m) => m.id === mealId);
  const done = (i: Item) => isDone(i, data.claims, data.expenses, activeIds);
  const glance = tripGlance(items, data.claims, data.expenses, activeIds, me);
  const missingIn = (list: ListKind) => items.filter((i) => i.list === list && !done(i)).length;
  const myQuantity = (itemId: string) =>
    claimsFor(itemId, data.claims).find((c) => c.userId === me)?.quantity ?? 0;
  // Shopping runs under way: mine, and who is buying each item right now.
  const myRun = data.runs.find((r) => r.shopperId === me);
  const activeRuns = new Map(data.runs.map((r) => [r.id, r]));
  const shopperOf = (itemId: string) => {
    const claim = claimsFor(itemId, data.claims).find((c) => c.runId && activeRuns.has(c.runId));
    return claim?.userId;
  };
  const runClaims = (runId: string) => data.claims.filter((c) => c.runId === runId);
  const organizer = memberById.get(me)?.role === 'organizer';

  return {
    me,
    activeIds,
    active,
    memberById,
    nameOf,
    displayNameOf,
    avatarOf,
    items,
    done,
    meals,
    mealOf,
    /** The trip's readiness: what the group shares, what of it is missing, and what's mine. */
    glance,
    /** Everything missing in one list, personal items too, as its own filter counts. */
    missingIn,
    myQuantity,
    myRun,
    shopperOf,
    runClaims,
    /** What a run may claim now: shared buy items nobody has, not bought yet. */
    runEligible: items.filter(
      (i) => !isPending(i.id) && isRunEligible(i, data.claims, data.expenses, me),
    ),
    status: (item: Item) => itemStatus(item, data.claims, data.expenses, activeIds, me),
    /** Who may edit or delete an expense, as the API allows: who added it, who paid, organizers. */
    mayChange: (e: Pick<Expense, 'createdBy' | 'paidBy'>) =>
      e.createdBy === me || e.paidBy === me || organizer,
    /** Who may delete a payment, as the API allows: who recorded it, either side, organizers. */
    mayDeletePayment: (p: Pick<Payment, 'createdBy' | 'fromUser' | 'toUser'>) =>
      p.createdBy === me || p.fromUser === me || p.toUser === me || organizer,
    /** Who pays whom to settle up, worked out by the API. */
    transfers: data.transfers,
    totalSpent: data.expenses.reduce((sum, e) => sum + e.amountAgorot, 0),
    myShare: data.expenses.reduce((sum, e) => sum + (owedShares(e).get(me) ?? 0), 0),
  };
}

export type TripView = ReturnType<typeof deriveTrip>;

/** Those of `ids` who aren't in the trip, each once: they left it, or were removed. */
export const notIn = (view: Pick<TripView, 'activeIds'>, ids: readonly string[]) =>
  [...new Set(ids)].filter((id) => !view.activeIds.includes(id));
