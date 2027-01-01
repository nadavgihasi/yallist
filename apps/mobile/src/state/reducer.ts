import {
  activeMemberIds,
  bulkKey,
  claimCap,
  MEAL_SLOTS,
  isRunEligible,
  neededFor,
  peopleComing,
  purchasedCount,
  seatsNeeded,
  seatsTaken,
  withQuantity,
  type BulkItem,
  type Claim,
  type CoverId,
  type Expense,
  type ExpensePart,
  type ItemKind,
  type LatLng,
  type ListKind,
  type Meal,
  type Rides,
} from '@yallist/domain';

import type { TripData } from './types';

import type { TripFields } from '@/features/trip/tripChanges';
import { addDays, daysBetween } from '@/lib/dates';

export interface NewItemInput {
  list: ListKind;
  name: string;
  kind: ItemKind;
  quantityNeeded: number;
  /**
   * A qty item's rule, one for every this many people; null: a fixed number. With a rule,
   * `quantityNeeded` is `storedQuantity`, which an API from before rules accepts.
   */
  perPeople?: number | null;
  /** Null: uncategorized. */
  categoryId: string | null;
  /** A buy item's amount (`2 ק״ג`); null: none. Left out, it stays as it is. */
  displayQty?: string | null;
  /** The meal it's an ingredient of; null: none. Left out, it stays as it is. */
  mealId?: string | null;
}

/** What an edit changes. How it's counted is left out when the form didn't touch it. */
export type ItemChanges = Omit<NewItemInput, 'kind' | 'quantityNeeded'> &
  Partial<Pick<NewItemInput, 'kind' | 'quantityNeeded'>>;

export interface NewExpenseInput {
  /** Made with the action (`newId`): the API adds it once, however often it is sent. */
  id: string;
  description: string;
  amountAgorot: number;
  paidBy: string;
  shares: string[];
  itemId?: string;
  /** Amounts split between some people only; see `Expense.parts`. */
  parts?: ExpensePart[];
  /** How many shares of the rest each takes, when not 1; see `Expense.weights`. */
  weights?: Record<string, number>;
  /** The day it was spent, when not today. */
  spentOn?: string;
}

/**
 * A change to an expense: only the fields given change; `parts: []` drops its parts, `weights: {}`
 * its weights.
 */
export type ExpenseChanges = Partial<
  Pick<Expense, 'description' | 'amountAgorot' | 'paidBy' | 'shares' | 'spentOn'> & {
    parts: ExpensePart[];
    weights: Record<string, number>;
  }
>;

/** How I get to the trip, as `PUT /rides/mine` takes it: my car (whole), a seat, or on my own. */
export type MyRide =
  | { kind: 'car'; seats: number; place: string | null; leavesAt: string | null }
  | { kind: 'seat'; driverId: string }
  | { kind: 'own' };

/** A category to create for an item. `id`: as an item's own. */
export interface NewCategory {
  id: string;
  name: string;
}

/** A change to a trip, sent to the API by `useTripAction`. */
export type Action =
  /**
   * Sets my claim on the item, or with `userId` assigns it to that member. `from`: the member it
   * moves from (reassigning), whose claim is dropped first.
   */
  | { type: 'setClaim'; itemId: string; quantity: number; userId?: string; from?: string }
  /** Packs or unpacks my claim on the item. */
  | { type: 'setPacked'; itemId: string; packed: boolean }
  // `id`: the app's own, so that sending it again adds nothing.
  // `at`: for the row shown before the API answers; never sent. Expenses and payments too.
  // `newCategory`: created first, and the item put in it.
  // `runId`: added in the store, so it joins my shopping run too.
  | {
      type: 'addItem';
      id: string;
      item: NewItemInput;
      claim: number;
      newCategory?: NewCategory;
      runId?: string;
      at: string;
    }
  | { type: 'deleteItem'; itemId: string }
  // Typed on a meal's sheet. `id` and `at` are the app's own, for the rows shown until the API
  // answers (`isPending`).
  | { type: 'addIngredients'; mealId: string; items: BulkItem[]; id: string; at: string }
  | { type: 'editItem'; itemId: string; changes: ItemChanges; newCategory?: NewCategory }
  // `color`: an accent index (`Category.color`); null or absent: by its place on the list.
  | { type: 'addCategory'; id: string; list: ListKind; name: string; color?: number | null }
  | { type: 'editCategory'; categoryId: string; name?: string; color?: number | null }
  | { type: 'reorderCategories'; list: ListKind; categoryIds: string[] }
  | { type: 'deleteCategory'; categoryId: string }
  | { type: 'setNote'; itemId: string; note: string }
  // `receipt`: a local photo (`pickReceipt`) to upload once the expense exists.
  | { type: 'addExpense'; expense: NewExpenseInput; receipt?: string; at: string }
  | { type: 'editExpense'; expenseId: string; changes: ExpenseChanges }
  | { type: 'deleteExpense'; expenseId: string }
  | { type: 'deleteReceipt'; expenseId: string }
  /** Anyone records that `fromUser` (default: me) paid `toUser`; it counts at once. */
  // `id`: as an expense's.
  | {
      type: 'recordPayment';
      id: string;
      toUser: string;
      amountAgorot: number;
      fromUser?: string;
      at: string;
    }
  | { type: 'deletePayment'; paymentId: string }
  | { type: 'approveMember' | 'declineMember' | 'removeMember'; userId: string }
  /** Organizers make an active member an organizer, or another organizer a regular member. */
  | { type: 'setRole'; userId: string; role: 'organizer' | 'member' }
  | { type: 'setCover'; cover: CoverId }
  // Only the fields the person changed: the rest may have changed on the server meanwhile.
  | ({ type: 'editTrip' } & Partial<TripFields>)
  /** Only what changed: the place (its name and point together), the hour or both. Null clears. */
  | {
      type: 'setMeetup';
      place?: { meetupText: string | null; meetupPoint: LatLng | null };
      meetupTime?: string | null;
    }
  /** Only the fields that changed; null clears one. */
  | { type: 'setStay'; stay: Partial<TripData['trip']['stay']> }
  | { type: 'setAlbum'; albumUrl: string | null }
  // The value, never a toggle, so sending it twice changes nothing.
  | { type: 'setSplitByPeople'; on: boolean }
  // Shopping runs (PACKING_SHOPPING_SPEC §4). Starting one needs the server's answer (the run's
  // id, what was skipped); the rest show at once and queue offline like any other change.
  | { type: 'startRun'; itemIds: string[] }
  | { type: 'addToRun'; runId: string; itemId: string }
  | { type: 'setInCart'; itemId: string; inCart: boolean }
  // `receipt`: a local photo to upload once the expense exists, as for addExpense.
  // `parts`: amounts split between other people than the rest (see owedShares).
  | {
      type: 'finishRun';
      runId: string;
      amountAgorot: number;
      shares: string[];
      parts?: ExpensePart[];
      weights?: Record<string, number>;
      receipt?: string;
    }
  | { type: 'cancelRun'; runId: string }
  | { type: 'setRide'; ride: MyRide }
  // `kind`: what I see myself as; a ride of another kind stays.
  | { type: 'dropRide'; kind: MyRide['kind'] }
  // How many come with me: the number, never a step, so sending it twice changes nothing.
  | { type: 'setCompanions'; count: number }
  // Its id is made with the action (`newId`), as an expense's.
  | { type: 'addMeal'; meal: Meal }
  // Only the fields changed. Cooks are who joins and who leaves, never the whole list, so two people
  // who start cooking at once are both in.
  | { type: 'editMeal'; mealId: string; changes: MealChanges; cooks: CookChanges }
  | { type: 'deleteMeal'; mealId: string };

export type MealChanges = Partial<Pick<Meal, 'day' | 'slot' | 'name'>>;
export interface CookChanges {
  add: string[];
  remove: string[];
}

/** The rides without this member: their car (with its riders), their seat, or their "on my own". */
function withoutRide(rides: Rides, userId: string): Rides {
  const { cars, own } = rides;
  return {
    ...rides,
    cars: cars
      .filter((c) => c.driverId !== userId)
      .map((c) =>
        c.riders.includes(userId) ? { ...c, riders: c.riders.filter((r) => r !== userId) } : c,
      ),
    own: own.filter((id) => id !== userId),
  };
}

/** `rides` after my change, or as it was where the API would refuse it or change nothing. */
function setRide(rides: Rides, ride: MyRide, me: string): Rides {
  const mine = rides.cars.find((c) => c.driverId === me);
  if (ride.kind === 'car') {
    const { seats, place, leavesAt } = ride;
    const car = {
      driverId: me,
      seats,
      riders: mine?.riders ?? [],
      ...(place && { place }),
      ...(leavesAt && { leavesAt }),
    };
    // Editing keeps the car's place in the list; a new one goes last.
    if (mine) return { ...rides, cars: rides.cars.map((c) => (c === mine ? car : c)) };
    const rest = withoutRide(rides, me);
    return { ...rest, cars: [...rest.cars, car] };
  }
  if (mine) return rides;
  if (ride.kind === 'own') {
    const rest = withoutRide(rides, me);
    return { ...rest, own: [...rest.own, me] };
  }
  const theirs = rides.cars.find((c) => c.driverId === ride.driverId);
  if (!theirs || theirs.riders.includes(me)) return rides;
  const taken = seatsTaken(theirs, rides.companions) + seatsNeeded(rides.companions, me);
  if (taken > theirs.seats) return rides;
  const rest = withoutRide(rides, me);
  return {
    ...rest,
    cars: rest.cars.map((c) =>
      c.driverId === ride.driverId ? { ...c, riders: [...c.riders, me] } : c,
    ),
  };
}

/** `rides` with `count` people coming with `userId`, or as it was where there's no room. */
function setCompanions(rides: Rides, count: number, userId: string): Rides {
  // An API from before them keeps none.
  if (!rides.companions) return rides;
  const car = rides.cars.find((c) => c.riders.includes(userId));
  const raises = count > (rides.companions[userId] ?? 0);
  if (car && raises && seatsTaken(car, rides.companions, userId) + 1 + count > car.seats) {
    return rides;
  }
  const { [userId]: _, ...others } = rides.companions;
  return { ...rides, companions: count ? { ...others, [userId]: count } : others };
}

/** Meals in the order they're eaten, as the API sends them; in one slot, the first added first. */
const inOrder = (meals: Meal[]) =>
  [...meals].sort(
    (a, b) => a.day.localeCompare(b.day) || MEAL_SLOTS.indexOf(a.slot) - MEAL_SLOTS.indexOf(b.slot),
  );

/** Marks the id of an item shown before the API made it: nothing may be sent about it. */
const PENDING = 'pending:';
export const isPending = (itemId: string) => itemId.startsWith(PENDING);

/**
 * The trip after `items/bulk` with a meal, as the API does it: what a list lacks is added at its
 * end, what it has on no meal becomes this one's, and the rest stays as it is.
 */
function addIngredients(
  data: TripData,
  action: Extract<Action, { type: 'addIngredients' }>,
  me: string,
): TripData {
  // A meal deleted meanwhile: the items go in all the same, on none.
  const meals = data.meals as Meal[] | undefined;
  const mealId = meals?.some((m) => m.id === action.mealId) ? action.mealId : undefined;
  const items = [...data.items];
  action.items.forEach((entry, n) => {
    const key = bulkKey(entry.list, entry.name);
    const held = items.filter((i) => bulkKey(i.list, i.name) === key);
    if (held.length > 0) {
      const free = held.findLast((i) => !meals?.some((m) => m.id === i.mealId));
      if (free && mealId) items[items.indexOf(free)] = { ...free, mealId };
      return;
    }
    const name = entry.category?.trim().toLowerCase();
    const category = data.categories.find(
      (c) => c.list === entry.list && c.name.trim().toLowerCase() === name,
    );
    const positions = items.filter((i) => i.list === entry.list).map((i) => i.position);
    items.push({
      id: `${PENDING}${action.id}:${n}`,
      list: entry.list,
      name: entry.name,
      kind: entry.kind,
      quantityNeeded: entry.quantityNeeded,
      position: Math.max(-1, ...positions) + 1,
      ...(category && { categoryId: category.id }),
      ...(entry.displayQty && { displayQty: entry.displayQty }),
      ...(mealId && { mealId }),
      createdBy: me,
      createdAt: action.at,
    });
  });
  return { ...data, items };
}

/** `categories` with a new one last on its list, unless it is there. */
function withCategory(
  categories: TripData['categories'],
  category: Omit<TripData['categories'][number], 'position'>,
): TripData['categories'] {
  if (categories.some((c) => c.id === category.id)) return categories;
  const positions = categories.filter((c) => c.list === category.list).map((c) => c.position);
  return [...categories, { ...category, position: Math.max(-1, ...positions) + 1 }];
}

/** The trip with a new item as the API will make it, with its category and my claim on it. */
function addItem(
  data: TripData,
  action: Extract<Action, { type: 'addItem' }>,
  me: string,
): TripData {
  // There already: the trip was loaded again after the API took it.
  if (data.items.some((i) => i.id === action.id)) return data;
  const { item, newCategory, runId } = action;
  let { categories } = data;
  let categoryId = item.categoryId ?? undefined;
  if (newCategory) {
    const named = categories.find(
      (c) => c.list === item.list && c.name.toLowerCase() === newCategory.name.toLowerCase(),
    );
    categoryId = named?.id ?? newCategory.id;
    if (!named) categories = withCategory(categories, { ...newCategory, list: item.list });
  }
  const people = peopleComing(activeMemberIds(data.members), data.rides?.companions);
  const positions = data.items.filter((i) => i.list === item.list).map((i) => i.position);
  const added: TripData['items'][number] = {
    id: action.id,
    list: item.list,
    name: item.name,
    kind: item.kind,
    quantityNeeded: item.perPeople ? neededFor(item.perPeople, people) : item.quantityNeeded,
    position: Math.max(-1, ...positions) + 1,
    ...(item.perPeople && { perPeople: item.perPeople }),
    ...(categoryId && { categoryId }),
    ...(item.displayQty && { displayQty: item.displayQty }),
    ...(item.mealId && { mealId: item.mealId }),
    createdBy: me,
    createdAt: action.at,
  };
  // In the store it joins my run whole; otherwise I take what I asked for, up to what's needed.
  const quantity = runId ? added.quantityNeeded : Math.min(action.claim, claimCap(added, [], me));
  return {
    ...data,
    categories,
    items: [...data.items, added],
    claims:
      quantity > 0
        ? [...data.claims, { itemId: added.id, userId: me, quantity, ...(runId && { runId }) }]
        : data.claims,
  };
}

/** `cooks` with who joins and without who leaves; joining wins, as in the API. */
const withCooks = (cooks: string[], { add, remove }: CookChanges) => [
  ...new Set([...cooks.filter((id) => !remove.includes(id)), ...add]),
];

/** Changing a claim by hand while it's in a run changes what's left of it after the run too. */
const withHeld = (c: Claim): Claim => (c.heldQuantity ? { ...c, heldQuantity: c.quantity } : c);

/** The claims once a run drops `unbought`: what was mine before the run stays mine. */
function withoutUnbought(claims: Claim[], unbought: (c: Claim) => boolean): Claim[] {
  return claims.flatMap((c) => {
    if (!unbought(c)) return [c];
    const { runId: _run, inCart: _inCart, heldQuantity, ...claim } = c;
    return heldQuantity ? [{ ...claim, quantity: heldQuantity }] : [];
  });
}

/**
 * `data` with every rule's number worked out from who's coming, as the API sends it; the same
 * object if none changed.
 */
function withNeeds(data: TripData): TripData {
  // Most trips have no rule, and then nothing needs counting.
  if (!data.items?.some((i) => i.perPeople)) return data;
  const people = peopleComing(activeMemberIds(data.members), data.rides?.companions);
  let changed = false;
  const items = data.items.map((item) => {
    if (!item.perPeople) return item;
    const quantityNeeded = neededFor(item.perPeople, people);
    if (quantityNeeded === item.quantityNeeded) return item;
    changed = true;
    return { ...item, quantityNeeded };
  });
  return changed ? { ...data, items } : data;
}

/**
 * The trip as it will be once the API accepts `action`, shown right away (optimistic update). New
 * rows go in under the ids the action made; balances and transfers wait for the API. Ingredients
 * typed on a meal get their ids from the API, so until then theirs stand in (`isPending`).
 */
export function applyAction(data: TripData, action: Action, me: string): TripData {
  return withNeeds(changedBy(data, action, me));
}

function changedBy(data: TripData, action: Action, me: string): TripData {
  // An API from before rides, still serving during a deploy, sends none.
  const rides = data.rides as Rides | undefined;
  // The same for an API from before meals.
  const meals = data.meals as Meal[] | undefined;
  switch (action.type) {
    case 'addIngredients':
      return addIngredients(data, action, me);
    case 'addItem':
      return addItem(data, action, me);
    case 'addCategory': {
      const { id, list, name, color } = action;
      const category = { id, list, name, ...(color != null && { color }) };
      return { ...data, categories: withCategory(data.categories, category) };
    }
    case 'addExpense': {
      const { itemId, parts, weights, spentOn, ...expense } = action.expense;
      if (data.expenses.some((e) => e.id === expense.id)) return data;
      const added: TripData['expenses'][number] = {
        ...expense,
        // The item shows as bought at once.
        itemIds: itemId ? [itemId] : [],
        itemCount: itemId ? 1 : 0,
        ...(parts?.length && { parts }),
        ...(weights && Object.keys(weights).length > 0 && { weights }),
        ...(spentOn && { spentOn }),
        createdBy: me,
        createdAt: action.at,
        hasReceipt: false,
      };
      return { ...data, expenses: [...data.expenses, added] };
    }
    case 'recordPayment': {
      const { id, fromUser = me, toUser, amountAgorot, at } = action;
      if (data.payments.some((p) => p.id === id)) return data;
      const payment = { id, fromUser, toUser, amountAgorot, createdBy: me, createdAt: at };
      return { ...data, payments: [...data.payments, payment] };
    }
    case 'setClaim': {
      const item = data.items.find((i) => i.id === action.itemId);
      if (!item) return data;
      const who = action.userId ?? me;
      // Reassigning: the claim it moves from goes first, as the API does.
      const kept = data.claims.filter(
        (c) => !(c.itemId === action.itemId && c.userId === action.from && c.userId !== who),
      );
      // Same cap the server enforces: never claim past what's still needed.
      const quantity = Math.min(action.quantity, claimCap(item, kept, who));
      const isTheirs = (c: Claim) => c.itemId === action.itemId && c.userId === who;
      const others = kept.filter((c) => !isTheirs(c));
      const theirs = kept.find(isTheirs) ?? { itemId: action.itemId, userId: who, quantity: 0 };
      const assigned = who === me ? theirs : { ...theirs, assignedBy: me };
      return {
        ...data,
        // Claiming more unpacks it, as the API does.
        claims: quantity > 0 ? [...others, withHeld(withQuantity(assigned, quantity))] : others,
      };
    }
    case 'setPacked':
      return {
        ...data,
        claims: data.claims.map((c) =>
          c.itemId === action.itemId && c.userId === me ? { ...c, packed: action.packed } : c,
        ),
      };
    case 'deleteItem':
      return {
        ...data,
        items: data.items.filter((i) => i.id !== action.itemId),
        claims: data.claims.filter((c) => c.itemId !== action.itemId),
        expenses: data.expenses.map((e) => ({
          ...e,
          itemIds: e.itemIds?.filter((id) => id !== action.itemId),
          // A run stays a run: its total is never the one item left's price.
          itemCount: purchasedCount(e),
        })),
      };
    case 'editItem': {
      const { changes, newCategory } = action;
      return {
        ...data,
        items: data.items.map((i) =>
          i.id === action.itemId
            ? {
                ...i,
                ...changes,
                // Only a qty item follows the group; null turns its rule off.
                perPeople:
                  (changes.kind ?? i.kind) !== 'qty'
                    ? undefined
                    : changes.perPeople === undefined
                      ? i.perPeople
                      : (changes.perPeople ?? undefined),
                // A new category has no id yet: the item stays where it is until the API answers.
                categoryId: newCategory ? i.categoryId : (changes.categoryId ?? undefined),
                displayQty:
                  changes.displayQty === undefined
                    ? i.displayQty
                    : (changes.displayQty ?? undefined),
                mealId: changes.mealId === undefined ? i.mealId : (changes.mealId ?? undefined),
              }
            : i,
        ),
      };
    }
    case 'editCategory': {
      const { categoryId, name, color } = action;
      return {
        ...data,
        categories: data.categories.map((c) => {
          if (c.id !== categoryId) return c;
          const next = { ...c, name: name ?? c.name };
          if (color === null) delete next.color;
          else if (color !== undefined) next.color = color;
          return next;
        }),
      };
    }
    case 'reorderCategories':
      return {
        ...data,
        categories: data.categories.map((c) => {
          const position = action.categoryIds.indexOf(c.id);
          return position < 0 ? c : { ...c, position };
        }),
      };
    case 'deleteCategory':
      return {
        ...data,
        categories: data.categories.filter((c) => c.id !== action.categoryId),
        items: data.items.map((i) =>
          i.categoryId === action.categoryId ? { ...i, categoryId: undefined } : i,
        ),
      };
    case 'setNote':
      return {
        ...data,
        items: data.items.map((i) =>
          i.id === action.itemId ? { ...i, note: action.note || undefined } : i,
        ),
      };
    case 'editExpense': {
      const { parts, weights, ...fields } = action.changes;
      return {
        ...data,
        expenses: data.expenses.map((e) => {
          if (e.id !== action.expenseId) return e;
          let edited: Expense = { ...e, ...fields };
          // Absent unless split in parts or by weight, as the API sends it.
          if (parts !== undefined) {
            const { parts: _old, ...rest } = edited;
            edited = parts.length > 0 ? { ...rest, parts } : rest;
          }
          if (weights !== undefined) {
            const { weights: _old, ...rest } = edited;
            edited = Object.keys(weights).length > 0 ? { ...rest, weights } : rest;
          }
          return edited;
        }),
      };
    }
    case 'deleteExpense':
      return { ...data, expenses: data.expenses.filter((e) => e.id !== action.expenseId) };
    case 'deleteReceipt':
      return {
        ...data,
        expenses: data.expenses.map((e) =>
          e.id === action.expenseId ? { ...e, hasReceipt: false } : e,
        ),
      };
    case 'deletePayment':
      return { ...data, payments: data.payments.filter((p) => p.id !== action.paymentId) };
    case 'approveMember':
    case 'declineMember':
    case 'removeMember': {
      const { type, userId } = action;
      return {
        ...data,
        members: data.members.map((m) =>
          m.userId === userId
            ? { ...m, status: type === 'approveMember' ? 'active' : 'removed' }
            : m,
        ),
        // A removed member's claims are dropped and their run cancelled: what they took is
        // missing again.
        claims: data.claims.filter((c) => type !== 'removeMember' || c.userId !== userId),
        runs: data.runs.filter((r) => type !== 'removeMember' || r.shopperId !== userId),
        ...(rides &&
          type === 'removeMember' && {
            rides: withoutRide(setCompanions(rides, 0, userId), userId),
          }),
        ...(meals &&
          type === 'removeMember' && {
            meals: meals.map((m) => ({ ...m, cooks: m.cooks.filter((id) => id !== userId) })),
          }),
      };
    }
    case 'setRole':
      return {
        ...data,
        members: data.members.map((m) =>
          m.userId === action.userId ? { ...m, role: action.role } : m,
        ),
      };
    case 'setCover':
      return { ...data, trip: { ...data.trip, cover: action.cover } };
    case 'editTrip': {
      const { type: _type, ...fields } = action;
      const trip = { ...data.trip, ...fields };
      // The whole trip moved: its meals move along, as in the API. Otherwise each keeps its date.
      const moved = daysBetween(data.trip.startsOn, trip.startsOn);
      return meals && moved !== 0 && moved === daysBetween(data.trip.endsOn, trip.endsOn)
        ? { ...data, trip, meals: meals.map((m) => ({ ...m, day: addDays(m.day, moved) })) }
        : { ...data, trip };
    }
    case 'setMeetup':
      return {
        ...data,
        trip: {
          ...data.trip,
          ...(action.place && {
            meetupText: action.place.meetupText ?? undefined,
            meetupPoint: action.place.meetupPoint ?? undefined,
          }),
          ...(action.meetupTime !== undefined && { meetupTime: action.meetupTime }),
        },
      };
    case 'setStay':
      return { ...data, trip: { ...data.trip, stay: { ...data.trip.stay, ...action.stay } } };
    case 'setAlbum':
      return { ...data, trip: { ...data.trip, albumUrl: action.albumUrl ?? undefined } };
    case 'addToRun': {
      const item = data.items.find((i) => i.id === action.itemId);
      if (!item || !isRunEligible(item, data.claims, data.expenses, me)) return data;
      const held = data.claims.find((c) => c.itemId === item.id);
      // What I already had is never lowered, though a rule may need less by now.
      const quantity = Math.max(item.quantityNeeded, held?.quantity ?? 0);
      const claim = { ...held, itemId: item.id, userId: me, quantity };
      return {
        ...data,
        claims: [
          ...data.claims.filter((c) => c !== held),
          { ...claim, runId: action.runId, ...(held && { heldQuantity: held.quantity }) },
        ],
      };
    }
    case 'setInCart':
      return {
        ...data,
        claims: data.claims.map((c) =>
          c.itemId === action.itemId && c.userId === me && c.runId
            ? { ...c, inCart: action.inCart || undefined }
            : c,
        ),
      };
    // What isn't in the cart leaves the run at once. The run stays until the API answers
    // (labelled as waiting while offline): the purchase needs the server's expense.
    case 'finishRun':
      return {
        ...data,
        claims: withoutUnbought(data.claims, (c) => c.runId === action.runId && !c.inCart),
      };
    case 'cancelRun':
      return {
        ...data,
        claims: withoutUnbought(data.claims, (c) => c.runId === action.runId),
        runs: data.runs.filter((r) => r.id !== action.runId),
      };
    case 'setSplitByPeople':
      // An API from before the setting would ignore it.
      return data.trip.splitByPeople === undefined
        ? data
        : { ...data, trip: { ...data.trip, splitByPeople: action.on } };
    case 'setRide':
      return rides ? { ...data, rides: setRide(rides, action.ride, me) } : data;
    case 'setCompanions':
      return rides ? { ...data, rides: setCompanions(rides, action.count, me) } : data;
    case 'addMeal':
      return meals && !meals.some((m) => m.id === action.meal.id)
        ? {
            ...data,
            // It takes items as the others do, so ingredients can go on a meal made offline.
            meals: inOrder([
              ...meals,
              { ...action.meal, takesItems: meals.every((m) => m.takesItems) },
            ]),
          }
        : data;
    case 'editMeal':
      return meals
        ? {
            ...data,
            meals: inOrder(
              meals.map((m) =>
                m.id === action.mealId
                  ? { ...m, ...action.changes, cooks: withCooks(m.cooks, action.cooks) }
                  : m,
              ),
            ),
          }
        : data;
    case 'deleteMeal':
      return meals
        ? {
            ...data,
            meals: meals.filter((m) => m.id !== action.mealId),
            // Its ingredients stay on the lists.
            items: data.items.map((i) =>
              i.mealId === action.mealId ? { ...i, mealId: undefined } : i,
            ),
          }
        : data;
    case 'dropRide': {
      if (!rides) return data;
      const mine =
        action.kind === 'car'
          ? rides.cars.some((c) => c.driverId === me)
          : action.kind === 'seat'
            ? rides.cars.some((c) => c.riders.includes(me))
            : rides.own.includes(me);
      return mine ? { ...data, rides: withoutRide(rides, me) } : data;
    }
    default:
      return data;
  }
}
