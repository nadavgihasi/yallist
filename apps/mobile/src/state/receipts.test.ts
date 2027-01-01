import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { uploadReceipt } from './receipts';

const mocks = vi.hoisted((): { client?: unknown } => ({}));

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-image-picker', () => ({}));
vi.mock('@/components/Toast', () => ({ showToast: () => {} }));
vi.mock('./store', () => ({
  get queryClient() {
    return mocks.client;
  },
}));
vi.mock('./trips', () => ({ tripKey: (id: string) => ['trip', id] }));
vi.mock('@/lib/api', async () => {
  const { hc } = await import('hono/client');
  const fetch = () => Promise.resolve(Response.json({ url: 'http://bucket.test', fields: {} }));
  return { api: hc('http://api.test', { fetch }) };
});

let client: QueryClient;
let refetched: ReturnType<typeof vi.fn<() => Promise<object>>>;
beforeEach(() => {
  client = new QueryClient();
  mocks.client = client;
  refetched = vi.fn(() => Promise.resolve({}));
  client.setQueryData(['trip', 't1'], {});
  const queryKey = ['trip', 't1'];
  new QueryObserver(client, { queryKey, queryFn: refetched, staleTime: Infinity }).subscribe(
    () => {},
  );
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('photo')));
  vi.stubGlobal(
    'XMLHttpRequest',
    class {
      status = 204;
      upload = {};
      onload?: () => void;
      open() {}
      send() {
        this.onload?.();
      }
    },
  );
});
afterEach(() => {
  client.clear();
  vi.unstubAllGlobals();
});

it('reloads the trip with its new receipt', async () => {
  expect(await uploadReceipt('t1', 'e1', 'blob:photo')).toBe(true);
  expect(refetched).toHaveBeenCalledOnce();
});

it('reloads it after the changes that wait, not over them and not never', async () => {
  let sent = () => {};
  void client
    .getMutationCache()
    .build(client, {
      mutationKey: ['trip', 't1'],
      mutationFn: () => new Promise<void>((resolve) => void (sent = resolve)),
    })
    .execute(undefined);
  const upload = uploadReceipt('t1', 'e1', 'blob:photo');
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(refetched).not.toHaveBeenCalled();
  sent();
  expect(await upload).toBe(true);
  expect(refetched).toHaveBeenCalledOnce();
});
