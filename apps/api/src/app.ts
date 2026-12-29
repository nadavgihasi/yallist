import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';

import type { Auth } from './auth';
import type { Db } from './db/client';
import { clientOf, CLIENT_HEADER, type Publish } from './realtime';
import type { ReceiptStore } from './receipts';
import { activityRoutes } from './routes/activity';
import { bagRoutes } from './routes/bag';
import { bulkItemRoutes } from './routes/bulk-items';
import { categoryRoutes } from './routes/categories';
import { feedbackRoutes, type FeedbackConfig } from './routes/feedback';
import { githubWebhookRoutes } from './routes/github-webhook';
import { inviteRoutes } from './routes/invites';
import { itemRoutes } from './routes/items';
import { mealRoutes } from './routes/meals';
import { meRoutes } from './routes/me';
import { moneyRoutes } from './routes/money';
import { receiptRoutes } from './routes/receipts';
import { rideRoutes } from './routes/rides';
import { runRoutes } from './routes/runs';
import { sentryWebhookRoutes, type SentryWebhookConfig } from './routes/sentry-webhook';
import { splitRoutes } from './routes/split';
import { telegramWebhookRoutes } from './routes/telegram-webhook';
import { tripRoutes } from './routes/trips';
import { reportError, tracing } from './sentry';

export function createApp(
  auth: Auth,
  db: Db,
  publish: Publish,
  feedback: FeedbackConfig,
  receipts: ReceiptStore,
  sentryWebhook: SentryWebhookConfig = { secret: null, telegram: null },
) {
  // Realtime is best effort: a failed publish is logged, the write has already succeeded.
  const notify = (tripId: string, client?: string) =>
    publish(tripId, client).catch((err: unknown) => console.error('Realtime publish failed', err));
  // Bag changes and joins don't name the client: the trips they touch aren't the sender's echo.
  const notifyTrip = (tripId: string) => notify(tripId);

  // Answers CORS preflights with a 2xx: API Gateway's `$default` route forwards them to this
  // Lambda. Deployed, API Gateway replaces these headers with its own (infra/app/core.ts);
  // locally, they're the ones the browser sees.
  return new Hono()
    .use(tracing())
    .use(cors())
    .onError(async (err, c) => {
      if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
      // Not `err` itself: Drizzle's message lists the query parameters (invite tokens, names).
      console.error(err.cause ?? err);
      await reportError(err.cause ?? err, `${c.req.method} ${c.req.routePath}`);
      return c.json({ error: 'Internal error' }, 500);
    })
    .get('/health', (c) => c.json({ ok: true }))
    .on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw))
    .route('/webhooks/sentry', sentryWebhookRoutes(sentryWebhook))
    .route('/webhooks/telegram', telegramWebhookRoutes(db, feedback.pipeline ?? null))
    .route('/webhooks/github', githubWebhookRoutes(db, feedback.pipeline ?? null))
    .route('/me/bag', bagRoutes(auth, db, notifyTrip))
    .route('/me', meRoutes(auth, db, receipts))
    .route('/feedback', feedbackRoutes(auth, db, feedback))
    .use('/trips/:tripId/*', async (c, next) => {
      await next();
      // After every successful write to a trip, so after its transaction committed. Names the
      // app session that wrote, so it can skip its own event.
      if (c.req.method !== 'GET' && c.res.ok) {
        await notify(c.req.param('tripId'), clientOf(c.req.header(CLIENT_HEADER)));
      }
    })
    .route('/trips', tripRoutes(auth, db, receipts))
    .route('/trips', categoryRoutes(auth, db))
    .route('/trips', itemRoutes(auth, db))
    .route('/trips', bulkItemRoutes(auth, db))
    .route('/trips', splitRoutes(auth, db))
    .route('/trips', moneyRoutes(auth, db, receipts))
    .route('/trips', activityRoutes(auth, db))
    .route('/trips', receiptRoutes(auth, db, receipts))
    .route('/trips', runRoutes(auth, db))
    .route('/trips', rideRoutes(auth, db))
    .route('/trips', mealRoutes(auth, db))
    .route('/invites', inviteRoutes(auth, db, notifyTrip));
}

/**
 * Serves `app` under the path of the API's public URL: a PR preview shares an HTTP API with
 * other PRs and gets `/pr-123/*` (infra/app/stacks/preview-pr.ts). Elsewhere the URL has no path.
 */
export function withBasePath(app: Hono, apiURL: string) {
  const basePath = new URL(apiURL).pathname.replace(/\/$/, '');
  return basePath ? new Hono().route(basePath, app) : app;
}

/** For the typed `hc` client in the app. */
export type AppType = ReturnType<typeof createApp>;
