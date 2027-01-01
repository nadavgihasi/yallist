export type ListKind = 'bring' | 'buy';
export type ItemKind = 'single' | 'qty' | 'each';
export type TemplateId =
  'camp' | 'grill' | 'zimmer' | 'beach' | 'hike' | 'trek' | 'flight' | 'ski' | 'blank';
export type MemberRole = 'organizer' | 'member';
export type MemberStatus = 'pending' | 'active' | 'removed';

export interface Member {
  userId: string;
  displayName: string;
  role: MemberRole;
  status: MemberStatus;
}

/** How many accent colors a category can pick from (`Category.color` is an index into them). */
export const CATEGORY_COLORS = 6;

/** A named group of items within one list of a trip. */
export interface Category {
  id: string;
  list: ListKind;
  name: string;
  position: number;
  /** The accent picked for it, `0`–`CATEGORY_COLORS - 1`. Absent: by its place on the list. */
  color?: number;
}

export interface Item {
  id: string;
  list: ListKind;
  /** Absent: uncategorized. */
  categoryId?: string;
  position: number;
  name: string;
  kind: ItemKind;
  /**
   * 1 for single, ≥2 for qty, ignored for each. With `perPeople`, worked out from who's coming,
   * and may be 1.
   */
  quantityNeeded: number;
  /** A qty item's rule: one for every this many people coming (`neededFor`). */
  perPeople?: number;
  unit?: string;
  /** Free text for buy items, e.g. "4 ק״ג". */
  displayQty?: string;
  note?: string;
  /** The meal it's an ingredient of. */
  mealId?: string;
  /** Who added it and when (ISO); the store screen shows items added during a run. */
  createdBy?: string;
  createdAt?: string;
}

export interface Claim {
  itemId: string;
  userId: string;
  quantity: number;
  arrived?: boolean;
  /** The shopping run that claimed it. */
  runId?: string;
  /** How much of it was theirs before their run took it: what they keep if it isn't bought. */
  heldQuantity?: number;
  /** The member who assigned it to the claimer; absent when they took it themselves. */
  assignedBy?: string;
  /** Checked off in the store, while its run is active. */
  inCart?: boolean;
  /** In the claimer's bag; the whole claim, not each unit. */
  packed?: boolean;
  /**
   * Not claimed by hand: the item is in the claimer's bag (התיק שלי), so they have it. Only on
   * per-person bring items, and only until it's packed, when it becomes an ordinary claim.
   */
  fromBag?: boolean;
}

/** An item in the user's bag (התיק שלי): something they always have at home. */
export interface BagItem {
  id: string;
  name: string;
  /** At least 1. */
  quantity: number;
}

export interface Expense {
  id: string;
  /** The buy items this purchase covers: they count as bought. */
  itemIds?: string[];
  /**
   * How many buy items the purchase covered, those deleted since included (`itemIds` drops them),
   * so a shopping run stays a run. From the API; absent on an expense the app just made.
   */
  itemCount?: number;
  description: string;
  amountAgorot: number;
  paidBy: string;
  /** Who added it: they, the payer and organizers may change it. From the API. */
  createdBy?: string;
  /** Participants the expense is split between: what its parts leave, if it has parts. */
  shares: string[];
  /** Amounts split between other people than the rest, such as a run's alcohol. */
  parts?: ExpensePart[];
  /**
   * How many shares of the rest each person takes (an adult 2, a child 1), by user id; anyone
   * not in it takes 1. Absent when everyone takes 1, as before weights existed.
   */
  weights?: Record<string, number>;
  /** A receipt photo is attached (fetched separately, as a short-lived link). */
  hasReceipt?: boolean;
  /** When it was added (ISO). From the API. */
  createdAt?: string;
  /** The day it was spent (`YYYY-MM-DD`), when not the day it was added. */
  spentOn?: string;
}

/** A part of an expense with its own participants; see `owedShares`. */
export interface ExpensePart {
  label: string;
  amountAgorot: number;
  shares: string[];
}

/** A settle-up transfer. Anyone in the trip records one, and it counts as soon as it's recorded. */
export interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amountAgorot: number;
  /** Who recorded it: the payer, the receiver or someone else in the trip. */
  createdBy: string;
  /** When it was recorded, ISO 8601. */
  createdAt: string;
}

/** The times of a day a meal can be at, in the day's order. */
export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

/** A meal the group plans to eat together. */
export interface Meal {
  id: string;
  /** `YYYY-MM-DD`. Outside the trip's dates if they changed since, other than by moving it. */
  day: string;
  slot: MealSlot;
  name: string;
  /** The active members who cook it, first come first. */
  cooks: string[];
  /** Items can be its ingredients. Absent with an API from before that. */
  takesItems?: boolean;
}

/** A member's car on the way to the trip. */
export interface Car {
  driverId: string;
  /**
   * Seats offered, 1 to `CAR_SEATS_MAX`, without the driver's; riders and who comes with them never
   * outnumber them.
   */
  seats: number;
  /** Where it leaves from. */
  place?: string;
  /** When it leaves, on the trip's first day: `HH:MM`. */
  leavesAt?: string;
  /** Who has a seat, first come first. */
  riders: string[];
}

/** How the trip's active members get there; anyone in neither list has no ride yet. */
export interface Rides {
  /** In the order they were offered. */
  cars: Car[];
  /** Who said they come on their own. */
  own: string[];
  /**
   * How many people without the app come with each member, who then needs that many seats more.
   * Active members with any only.
   */
  companions: Record<string, number>;
}
