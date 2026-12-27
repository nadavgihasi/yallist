import { Hono } from 'hono';
import { z } from 'zod';

import { fail, validate } from '../access';
import { requireUser, type Auth } from '../auth';
import { activityAbout, activityPage } from '../dal/activity';
import { expenseNames } from '../dal/expenses';
import { memberUserIds, requireMember } from '../dal/members';
import { paymentPeople } from '../dal/payments';
import type { Db } from '../db/client';
import { transact } from '../db/tx';
import { fromCursor, readPayload, toCursor, toMoneyEntries } from '../money-history';

const PAGE_SIZE = 30;

const tripParam = z.object({ tripId: z.uuid() });
/** `filter` is required, so a later full feed can be what no filter means. */
const query = z.object({ filter: z.literal('money'), cursor: z.string().max(200).optional() });

const ids = (values: (string | null | undefined)[]) => [
  ...new Set(values.filter((v) => v != null)),
];

/** The trip's activity log, read. So far only its money entries: the app's money history. */
export const activityRoutes = (auth: Auth, db: Db) =>
  new Hono()
    .use(requireUser(auth))

    // Newest first, a page at a time: who added, changed or deleted which expense or payment.
    .get('/:tripId/activity', validate('param', tripParam), validate('query', query), async (c) => {
      const { tripId } = c.req.valid('param');
      const { cursor } = c.req.valid('query');
      const after = cursor === undefined ? undefined : fromCursor(cursor);
      if (after === null) throw fail(400, 'Bad cursor');
      const result = await transact(db, async (tx) => {
        await requireMember(tx, tripId, c.var.user.id);
        // One more than a page, to know whether another follows.
        const found = await activityPage(tx, tripId, PAGE_SIZE + 1, after);
        const rows = found.slice(0, PAGE_SIZE);
        const payloads = rows.map((r) => readPayload(r.payload));
        const [members, expenses, payments] = await Promise.all([
          memberUserIds(tx, tripId),
          expenseNames(tx, tripId, ids(payloads.map((p) => p.expenseId))),
          paymentPeople(tx, tripId, ids(payloads.map((p) => p.paymentId))),
        ]);
        const lookups = {
          members,
          expenses: new Map(expenses.map((e) => [e.id, e.description])),
          payments: new Map(payments.map((p) => [p.id, p])),
        };
        let entries = toMoneyEntries(rows, lookups);

        // Old entries of what was deleted: other entries may hold what these don't.
        const expenseIds = ids(
          entries.map((e) => ('expenseId' in e && e.name === null ? e.expenseId : null)),
        );
        const paymentIds = ids(
          entries.map((e) =>
            'paymentId' in e && [e.fromUser, e.toUser, e.amountAgorot].includes(null)
              ? e.paymentId
              : null,
          ),
        );
        if (expenseIds.length > 0 || paymentIds.length > 0) {
          const about = await activityAbout(tx, tripId, expenseIds, paymentIds);
          entries = toMoneyEntries(rows, { ...lookups, about });
        }
        return {
          entries,
          nextCursor: found.length > PAGE_SIZE ? toCursor(rows.at(-1)!) : null,
        };
      });
      return c.json(result);
    });
