import {
  CAR_SEATS_MAX,
  CATEGORY_COLORS,
  COMPANIONS_MAX,
  COVER_IDS,
  MAX_WEIGHT,
  MEAL_SLOTS,
  type ItemKind,
  type ListKind,
  type MemberRole,
  type MemberStatus,
  type TemplateId,
} from '@yallist/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

/**
 * SPEC §3 tables, kept within Aurora DSQL's SQL subset: no enum types (DSQL has no CREATE TYPE),
 * so enums are text with a CHECK; UUID keys; money in integer agorot.
 * Foreign keys are enforced by DSQL. They use the default NO ACTION, not CASCADE: a cascade
 * counts towards DSQL's 3,000-rows-per-transaction limit, so deletes are done in code.
 */

export const TEMPLATE_IDS = [
  'camp',
  'grill',
  'zimmer',
  'beach',
  'hike',
  'trek',
  'flight',
  'ski',
  'blank',
] as const satisfies TemplateId[];
export const LISTS = ['bring', 'buy'] as const satisfies ListKind[];
export const KINDS = ['single', 'qty', 'each'] as const satisfies ItemKind[];
export const ROLES = ['organizer', 'member'] as const satisfies MemberRole[];
const MEMBER_STATUSES = ['pending', 'active', 'removed'] as const satisfies MemberStatus[];
/** How a `removed` member got out: only one who left may join again from the link. */
export const REMOVED_REASONS = ['left', 'removed', 'declined'] as const;
export type RemovedReason = (typeof REMOVED_REASONS)[number];
export const TRIP_STATUSES = ['planning', 'ended', 'archived'] as const;
const PAYMENT_STATUSES = ['marked', 'confirmed'] as const;
export const RIDE_KINDS = ['car', 'seat', 'own'] as const;
export const RUN_STATUSES = ['active', 'done', 'cancelled'] as const;

function oneOf(name: string, column: AnyPgColumn, values: readonly string[]) {
  const list = sql.raw(values.map((v) => `'${v}'`).join(', '));
  return check(name, sql`${column} in (${list})`);
}

const positive = (name: string, column: AnyPgColumn) => check(name, sql`${column} > 0`);

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const userRef = (name: string) => uuid(name).references(() => profiles.id);

// Better Auth's tables (src/auth.ts), as its Drizzle schema generator writes them for
// `generateId: 'uuid'` and `usePlural`, with timestamptz. Its sessions and accounts cascade
// on user delete; a user has a handful of each, far below DSQL's row limit.

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  /** Set by the anonymous plugin for guests. */
  isAnonymous: boolean('is_anonymous').default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The bearer token. */
    token: text('token').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The provider's user id, e.g. the Google `sub`. */
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('accounts_user_idx').on(t.userId)],
);

/** Short-lived values such as OAuth state. */
export const verifications = pgTable(
  'verifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('verifications_identifier_idx').on(t.identifier)],
);

/** One per user, created on first sign-in (src/auth.ts). */
export const profiles = pgTable('profiles', {
  id: uuid('id')
    .primaryKey()
    .references(() => users.id),
  displayName: text('display_name').notNull(),
  avatarColor: text('avatar_color').notNull(),
  /** Their uploaded photo in the photos bucket (src/avatars.ts); without one, their Google picture. */
  avatarKey: text('avatar_key'),
  /** Shown to trip-mates so they can pay via Bit/PayBox. */
  paymentPhone: text('payment_phone'),
  notifyUpdates: boolean('notify_updates').notNull().default(true),
  notifyDayBefore: boolean('notify_day_before').notNull().default(true),
  notifySettle: boolean('notify_settle').notNull().default(true),
  /**
   * Whether items show their picture. Null is the default, on: DSQL can't add a column with a
   * default, so the API reads null as true (routes/me.ts).
   */
  showItemIcons: boolean('show_item_icons'),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const trips = pgTable(
  'trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    template: text('template', { enum: TEMPLATE_IDS }).notNull(),
    /**
     * Nullable only because DSQL can't add a column with a default: the API always sets it, and
     * older trips were backfilled from their template.
     */
    cover: text('cover', { enum: COVER_IDS }),
    currency: text('currency').notNull().default('ILS'),
    requireApproval: boolean('require_approval').notNull().default(false),
    /** Where the group meets: a place's name or address, or a Google Maps or Waze link. */
    meetupText: text('meetup_text'),
    /** The meetup point picked on the map, in degrees; both or neither. */
    meetupLat: doublePrecision('meetup_lat'),
    meetupLng: doublePrecision('meetup_lng'),
    /** When the group meets, on the trip's first day: `HH:MM`. With a place or without one. */
    meetupTime: text('meetup_time'),
    /** Where the group sleeps, written as `meetup_text` is. */
    stayPlace: text('stay_place'),
    /** When they can come in on the first day, and must be out on the last: `HH:MM`. */
    stayCheckIn: text('stay_check_in'),
    stayCheckOut: text('stay_check_out'),
    /** A booking number, a door code: for the trip's members only (toTrip). */
    stayNote: text('stay_note'),
    /** A Google Photos album link. */
    albumUrl: text('album_url'),
    /**
     * New expenses weigh each person by who comes with them. Null is off: DSQL can't add a
     * default.
     */
    splitByPeople: boolean('split_by_people'),
    /**
     * The trip it was started from (`POST /trips/:tripId/duplicate`), for offering its people the
     * invite. No foreign key: an API from before this column couldn't delete that trip. An id left
     * behind is harmless, as it's only looked up among one's own trips.
     */
    startedFrom: uuid('started_from'),
    inviteToken: text('invite_token').notNull().unique(),
    status: text('status', { enum: TRIP_STATUSES }).notNull().default('planning'),
    createdBy: userRef('created_by').notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    oneOf('trips_template_check', t.template, TEMPLATE_IDS),
    oneOf('trips_status_check', t.status, TRIP_STATUSES),
    oneOf('trips_cover_check', t.cover, COVER_IDS),
  ],
);

export const tripMembers = pgTable(
  'trip_members',
  {
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    userId: userRef('user_id').notNull(),
    role: text('role', { enum: ROLES }).notNull(),
    status: text('status', { enum: MEMBER_STATUSES }).notNull(),
    /**
     * Set when status becomes `removed`, null otherwise (a CHECK enforces the latter). Null on a
     * `removed` row means it was removed before this column existed: the activity log decides
     * (legacyRemovedReason).
     */
    removedReason: text('removed_reason', { enum: REMOVED_REASONS }),
    /** Snapshot at join, editable. */
    displayName: text('display_name').notNull(),
    /** When they last became active, or asked to join while pending. */
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * How many people without the app come with them, for the rides and the split. Null: nobody, or not said.
     * Cleared when their status changes.
     */
    companions: integer('companions'),
  },
  (t) => [
    primaryKey({ columns: [t.tripId, t.userId] }),
    index('trip_members_user_idx').on(t.userId),
    oneOf('trip_members_role_check', t.role, ROLES),
    oneOf('trip_members_status_check', t.status, MEMBER_STATUSES),
    oneOf('trip_members_removed_reason_check', t.removedReason, REMOVED_REASONS),
    // A reason only on a removed row: code that brings a member back without clearing it (the
    // API before this column, during a rollback or deploy overlap) fails instead of leaving a
    // stale reason that would decide a later removal.
    check(
      'trip_members_removed_reason_status_check',
      sql`${t.status} = 'removed' or ${t.removedReason} is null`,
    ),
    // Not tied to `status`: an API from before this column removes a member without clearing it.
    check(
      'trip_members_companions_check',
      sql`${t.companions} between 1 and ${sql.raw(String(COMPANIONS_MAX))}`,
    ),
  ],
);

/**
 * A trip's named groups of items, ordered within their list. They exist apart from items, so a
 * category can be empty. Names are unique per list ignoring case; the index covers exact
 * duplicates (DSQL has no expression indexes), the API checks case under the trip lock.
 */
export const tripCategories = pgTable(
  'trip_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    list: text('list', { enum: LISTS }).notNull(),
    name: text('name').notNull(),
    position: integer('position').notNull(),
    /** An accent index picked by a member; null: the accent of its place on the list. */
    color: integer('color'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('trip_categories_name_idx').on(t.tripId, t.list, t.name),
    oneOf('trip_categories_list_check', t.list, LISTS),
    check(
      'trip_categories_color_check',
      sql`${t.color} between 0 and ${sql.raw(String(CATEGORY_COLORS - 1))}`,
    ),
  ],
);

export const items = pgTable(
  'items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    list: text('list', { enum: LISTS }).notNull(),
    /** Null: uncategorized. A category of the item's own list. */
    categoryId: uuid('category_id').references(() => tripCategories.id),
    /**
     * The free-text category from before trip_categories; every live row has been moved into
     * `categoryId` (soft-deleted ones may still carry text, which nothing reads) and new rows
     * store ''. DSQL can drop columns (see 0013_drop_place_text), but this one is NOT NULL
     * without a default: code that still writes it fails once it is dropped, and code that no
     * longer writes it fails while it exists, so it stays for now.
     */
    legacyCategory: text('category').notNull(),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    kind: text('kind', { enum: KINDS }).notNull(),
    /**
     * 1 for single, ≥2 for qty, ignored for each. With a rule (`perPeople`), only a stand-in for an
     * API from before rules: how many were needed at the item's last write, at least 2.
     */
    quantityNeeded: integer('quantity_needed').notNull().default(1),
    /**
     * A qty item's rule: one for every this many people coming; null: a fixed number. Counts only
     * while `kind` is `qty`, as an API from before it may change the kind and leave this.
     */
    perPeople: integer('per_people'),
    unit: text('unit'),
    /** Free text for buy items, e.g. "4 ק״ג". */
    displayQty: text('display_qty'),
    note: text('note'),
    /**
     * The meal it's an ingredient of. No foreign key: an API from before this column, serving
     * during a deploy or after a rollback, couldn't delete such a meal. An id it leaves behind is
     * read as null (loadTrips).
     */
    mealId: uuid('meal_id'),
    createdBy: userRef('created_by').notNull(),
    createdAt: createdAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('items_trip_idx').on(t.tripId),
    oneOf('items_list_check', t.list, LISTS),
    oneOf('items_kind_check', t.kind, KINDS),
    positive('items_quantity_needed_check', t.quantityNeeded),
  ],
);

export const claims = pgTable(
  'claims',
  {
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id),
    userId: userRef('user_id').notNull(),
    quantity: integer('quantity').notNull(),
    /** Set in trip-day mode. */
    arrivedAt: timestamp('arrived_at', { withTimezone: true }),
    /** The shopping run that claimed it. */
    runId: uuid('run_id').references((): AnyPgColumn => shoppingRuns.id),
    /** What the shopper had claimed before the run took the item, which they keep if it isn't
     * bought; null: nothing. */
    heldQuantity: integer('held_quantity'),
    /** Checked off in the store; means something only while the run is active. */
    inCartAt: timestamp('in_cart_at', { withTimezone: true }),
    /** In the claimer's bag. Only they set it; claiming more clears it. */
    packedAt: timestamp('packed_at', { withTimezone: true }),
    /** The member who last set this claim for the claimer (assigned it); null: they took it. */
    assignedBy: userRef('assigned_by'),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.itemId, t.userId] }),
    positive('claims_quantity_check', t.quantity),
  ],
);

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    /**
     * The buy-list item a single-item purchase covers, from before expense_items, which is what
     * "bought" reads. No longer written. Once a deploy with that change has run,
     * backfillExpenseItems can go, and after that this column can be dropped.
     */
    itemId: uuid('item_id').references(() => items.id),
    description: text('description').notNull(),
    amountAgorot: integer('amount_agorot').notNull(),
    paidBy: userRef('paid_by').notNull(),
    createdBy: userRef('created_by').notNull(),
    receiptPath: text('receipt_path'),
    createdAt: createdAt(),
    /** The day it was spent, when entered after the fact; null is the day it was added. */
    spentOn: date('spent_on', { mode: 'string' }),
  },
  (t) => [
    index('expenses_trip_idx').on(t.tripId),
    positive('expenses_amount_check', t.amountAgorot),
  ],
);

/** The participants an expense is split between. */
export const expenseShares = pgTable(
  'expense_shares',
  {
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id),
    userId: userRef('user_id').notNull(),
    /** How many shares of the rest they take (an adult 2, a child 1); null is 1. */
    weight: integer('weight'),
  },
  (t) => [
    primaryKey({ columns: [t.expenseId, t.userId] }),
    check(
      'expense_shares_weight_check',
      sql`${t.weight} between 1 and ${sql.raw(String(MAX_WEIGHT))}`,
    ),
  ],
);

/**
 * A part of an expense split between other people than the rest, such as the alcohol of a
 * shopping run: its amount is split equally between its own shares (expense_part_shares), and
 * what the parts leave is split between the expense's shares. The parts add up to less than the
 * expense; an expense without parts is split equally as a whole.
 */
export const expenseParts = pgTable(
  'expense_parts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id),
    /** Order on the expense. */
    position: integer('position').notNull(),
    label: text('label').notNull(),
    amountAgorot: integer('amount_agorot').notNull(),
  },
  (t) => [
    index('expense_parts_expense_idx').on(t.expenseId),
    positive('expense_parts_amount_check', t.amountAgorot),
  ],
);

/** The participants a part of an expense is split between. */
export const expensePartShares = pgTable(
  'expense_part_shares',
  {
    partId: uuid('part_id')
      .notNull()
      .references(() => expenseParts.id),
    userId: userRef('user_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.partId, t.userId] })],
);

/** The buy items a purchase covers: one expense per item at most, so an item is bought once. */
export const expenseItems = pgTable(
  'expense_items',
  {
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id),
  },
  (t) => [
    primaryKey({ columns: [t.expenseId, t.itemId] }),
    unique('expense_items_item_unique').on(t.itemId),
  ],
);

/**
 * One shopper's trip to the store: they claim many buy items at once, check them off, and pay
 * once. At most one active run per shopper and trip. DSQL has no partial indexes, so `active` is
 * true while the run is active and null after; nulls are distinct in a unique index, so the
 * unique (trip, shopper, active) allows any number of finished runs and one active one.
 */
export const shoppingRuns = pgTable(
  'shopping_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    shopperId: userRef('shopper_id').notNull(),
    status: text('status', { enum: RUN_STATUSES }).notNull(),
    active: boolean('active'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    expenseId: uuid('expense_id').references(() => expenses.id),
  },
  (t) => [
    unique('shopping_runs_active_unique').on(t.tripId, t.shopperId, t.active),
    oneOf('shopping_runs_status_check', t.status, RUN_STATUSES),
    check(
      'shopping_runs_active_check',
      sql`(${t.status} = 'active' and ${t.active}) or (${t.status} <> 'active' and ${t.active} is null)`,
    ),
  ],
);

/**
 * A recorded settle-up transfer. Any member records one, for any two people, and it counts at
 * once: `status` is always `confirmed` for new rows (`marked` is from before, and counts the same).
 */
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    fromUser: userRef('from_user').notNull(),
    toUser: userRef('to_user').notNull(),
    amountAgorot: integer('amount_agorot').notNull(),
    status: text('status', { enum: PAYMENT_STATUSES }).notNull().default('marked'),
    markedAt: timestamp('marked_at', { withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    /** Who recorded it; null before anyone could record a payment but its payer. */
    createdBy: userRef('created_by'),
  },
  (t) => [
    index('payments_trip_idx').on(t.tripId),
    positive('payments_amount_check', t.amountAgorot),
    oneOf('payments_status_check', t.status, PAYMENT_STATUSES),
  ],
);

/**
 * How a member gets to the trip: they drive (`car`), sit in someone's car (`seat`) or come on
 * their own (`own`); no row while they haven't said. One row per person, so the key itself keeps
 * them to one of these. A seat names its driver and not the car's row, whose key mergeUser moves;
 * dal/rides.ts keeps the two together.
 */
export const tripRides = pgTable(
  'trip_rides',
  {
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    userId: userRef('user_id').notNull(),
    kind: text('kind', { enum: RIDE_KINDS }).notNull(),
    /** A car's: how many others fit, without the driver. */
    seats: integer('seats'),
    /** A car's, optional: where it leaves from. */
    place: text('place'),
    /** A car's, optional: when it leaves on the trip's first day, `HH:MM`. */
    leavesAt: text('leaves_at'),
    /** A seat's: whose car. */
    driverId: userRef('driver_id'),
    /** When they offered this car or took this seat: the order of cars, and of riders in one. */
    since: timestamp('since', { withTimezone: true }).notNull().defaultNow(),
    /** Written on every change to a car or its seats, which is what serializes them (lockCar). */
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.tripId, t.userId] }),
    oneOf('trip_rides_kind_check', t.kind, RIDE_KINDS),
    check(
      'trip_rides_seats_check',
      sql`(${t.kind} = 'car') = (${t.seats} is not null) and ${t.seats} between 1 and ${sql.raw(String(CAR_SEATS_MAX))}`,
    ),
    check(
      'trip_rides_driver_check',
      sql`(${t.kind} = 'seat') = (${t.driverId} is not null) and ${t.driverId} <> ${t.userId}`,
    ),
  ],
);

/**
 * A meal of the trip. `day` is a date and not a day's number, so changing how long the trip is
 * doesn't move meals; moving the whole trip does (shiftMeals). `slot` has no CHECK: the API checks
 * it, and another one then needs no change to the table, which DSQL couldn't make.
 */
export const tripMeals = pgTable(
  'trip_meals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    day: date('day').notNull(),
    slot: text('slot', { enum: MEAL_SLOTS }).notNull(),
    name: text('name').notNull(),
    createdBy: userRef('created_by').notNull(),
    createdAt: createdAt(),
    /** Written on every change to the meal or its cooks, which is what serializes them (lockMeal). */
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('trip_meals_trip_idx').on(t.tripId)],
);

/** Who cooks a meal: nobody, one member or several. */
export const mealCooks = pgTable(
  'meal_cooks',
  {
    mealId: uuid('meal_id')
      .notNull()
      .references(() => tripMeals.id),
    userId: userRef('user_id').notNull(),
    /** The order they joined in. */
    since: timestamp('since', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.mealId, t.userId] })],
);

/** Written by the API in the same transaction as the change it records; money history reads it. */
export const activity = pgTable(
  'activity',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    /** Null for system events. */
    actor: userRef('actor'),
    type: text('type').notNull(),
    payload: jsonb('payload').notNull().default({}),
    /**
     * A payment row's payer and receiver; on a ride's row, `toUser` is the driver whose seat was
     * taken or left, or the rider who lost theirs; on a cook's row, the cook; on a claim a split handed out, who got it. In columns so that merging users moves them;
     * null on other rows, and on payments logged before these existed.
     */
    fromUser: userRef('from_user'),
    toUser: userRef('to_user'),
    createdAt: createdAt(),
  },
  (t) => [index('activity_trip_idx').on(t.tripId, t.createdAt)],
);

/**
 * Dead: new trips are seeded from `@yallist/domain` TEMPLATES, and nothing reads or reloads this
 * table any more. It stays only so the API version still serving during a deploy can read it;
 * a follow-up migration drops it.
 */
export const templateItems = pgTable(
  'template_items',
  {
    template: text('template', { enum: TEMPLATE_IDS }).notNull(),
    list: text('list', { enum: LISTS }).notNull(),
    /** Order within the template's list. */
    position: integer('position').notNull(),
    category: text('category').notNull(),
    name: text('name').notNull(),
    kind: text('kind', { enum: KINDS }).notNull(),
    quantityNeeded: integer('quantity_needed').notNull(),
    unit: text('unit'),
    displayQty: text('display_qty'),
  },
  (t) => [primaryKey({ columns: [t.template, t.list, t.position] })],
);

export const FEEDBACK_KINDS = ['feature', 'bug'] as const;
export const PLATFORMS = ['ios', 'android', 'web'] as const;
/**
 * Where a production feature request is in the remote pipeline
 * (docs/plans/remote-feature-pipeline.md): offered on Telegram, waiting for the owner's details,
 * approved (the feature implementer routine was fired; a PR may follow), rejected, or done (its PR closed).
 */
export const PIPELINE_STATES = [
  'sent',
  'awaiting_details',
  'approved',
  'rejected',
  'done',
] as const;

/** Feature requests and bug reports sent from the app; each is also a GitHub issue when possible. */
export const feedback = pgTable(
  'feedback',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userRef('user_id').notNull(),
    kind: text('kind', { enum: FEEDBACK_KINDS }).notNull().default('feature'),
    title: text('title').notNull(),
    body: text('body').notNull(),
    appVersion: text('app_version').notNull(),
    platform: text('platform', { enum: PLATFORMS }).notNull(),
    stage: text('stage').notNull(),
    /** Set once the issue is created; null while the API has no GitHub token, or it failed. */
    githubIssueNumber: integer('github_issue_number'),
    /**
     * When opening the issue started: a claim, so only one sender opens it. Set alone while in
     * flight (or after a crash mid-send), cleared if it failed. The daily issue cap counts these.
     */
    githubIssueAt: timestamp('github_issue_at', { withTimezone: true }),
    /** Null until the request is offered on Telegram (production feature requests only). */
    pipelineState: text('pipeline_state', { enum: PIPELINE_STATES }),
    /** The Telegram message with the request and its buttons; later messages reply to it. */
    telegramMessageId: integer('telegram_message_id'),
    /** The "Details for #N?" prompt; the owner's reply to it carries the details. */
    telegramPromptId: integer('telegram_prompt_id'),
    /** The owner's instructions, sent with Approve + details. */
    ownerDetails: text('owner_details'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    /** Who approved or rejected it: their Telegram user id and name. */
    decidedBy: text('decided_by'),
    /** The feature implementer routine's session for this request, on claude.ai. */
    routineSessionUrl: text('routine_session_url'),
    /** The PR the session opened (head branch `claude/issue-<n>-…`). */
    prNumber: integer('pr_number'),
    /** When the preview URL was sent; only the first successful deployment notifies. */
    previewNotifiedAt: timestamp('preview_notified_at', { withTimezone: true }),
    /** The PR commit offered for merging (its PR workflow passed); offered once per commit. */
    mergeSha: text('merge_sha'),
    /** The Telegram message with the Merge button for `mergeSha`. */
    mergeMessageId: integer('merge_message_id'),
    /** Who pressed Merge (Telegram id and name); set while merging, kept once merged. */
    mergedBy: text('merged_by'),
    createdAt: createdAt(),
  },
  (t) => [
    index('feedback_user_idx').on(t.userId, t.createdAt),
    oneOf('feedback_kind_check', t.kind, FEEDBACK_KINDS),
    oneOf('feedback_platform_check', t.platform, PLATFORMS),
    oneOf('feedback_pipeline_state_check', t.pipelineState, PIPELINE_STATES),
  ],
);

/**
 * "My bag" (התיק שלי): what the user always has at home. A per-person bring item of the same
 * name counts as theirs in every trip (dal/bag.ts). Removing one only sets `deletedAt`, so a
 * trip that already ended keeps what the bag held then. Names are unique among a user's live
 * rows, enforced in code under the profile's lock (DSQL has no partial unique index).
 */
export const bagItems = pgTable(
  'bag_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userRef('user_id').notNull(),
    name: text('name').notNull(),
    quantity: integer('quantity').notNull(),
    createdAt: createdAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('bag_items_user_idx').on(t.userId),
    positive('bag_items_quantity_check', t.quantity),
  ],
);
