import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { defaultShouldDehydrateQuery, QueryClient, type Query } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { Loader } from '@/components/Loader';
import { showToast } from '@/components/Toast';
import { he } from '@/i18n/he';
import { setAuth, signOut as endSession, statusOf, type AuthResult } from '@/lib/api';
import { forgetKeptPhotos } from '@/lib/useKeptPhoto';

import { CACHE_BUSTER, isPersisted } from './cacheBuster';
import { clearDrafts } from './moneyDrafts';
import type { Me } from './types';
import { withoutWaiting } from './waiting';

/**
 * The session (bearer token and user, in AsyncStorage: localStorage on web) and the API data
 * (TanStack Query, its cache persisted too, so trips still open with weak reception).
 */
const SESSION_KEY = 'yallist/session';
const WEEK = 7 * 24 * 60 * 60 * 1000;

interface Session {
  token: string;
  me: Me;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: WEEK,
      staleTime: 10_000,
      // Network and server errors are worth retrying; a 4xx answer won't change.
      retry: (count, error) => count < 3 && (statusOf(error) ?? 500) >= 500,
    },
  },
});

// One object: the provider restores the cache again whenever this changes.
const persistOptions = {
  persister: createAsyncStoragePersister({
    storage: AsyncStorage,
    key: 'yallist/cache',
    serialize: (client) =>
      JSON.stringify(withoutWaiting(client, queryClient.getMutationCache().getAll())),
  }),
  maxAge: WEEK,
  // Keyed on the shape of the cached data, not the build: an update keeps the saved trips unless
  // that shape changed (then the old cache is dropped rather than restored in a stale shape).
  buster: CACHE_BUSTER,
  dehydrateOptions: {
    // Only the queries whose shape the buster covers.
    shouldDehydrateQuery: (query: Query) =>
      defaultShouldDehydrateQuery(query) && isPersisted(query.queryKey),
    // Queries only. A change still queued offline would be restored without its mutationFn, so it
    // could never be sent, and it would hold up every later change to its trip (same `scope`).
    shouldDehydrateMutation: () => false,
  },
};

/**
 * What the cache restored is shown at once, but never taken as fresh: it was saved up to a
 * second after its last change (the persister's throttle) and keeps its fetch time, so a reload
 * within `staleTime` of a change would otherwise show the screen from before it, and not refetch.
 */
const refetchRestored = () => void queryClient.invalidateQueries();

interface SessionContext {
  me?: Me;
  signIn: (result: AuthResult) => Promise<void>;
  /** Ends the session here even when the server can't be reached. */
  signOut: () => Promise<void>;
}

const Context = createContext<SessionContext | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  // undefined while loading; null when signed out.
  const [session, setSession] = useState<Session | null>();

  const forget = () => {
    AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
    queryClient.clear();
    clearDrafts();
    // The profile photos of the user's trip-mates, kept on the device.
    forgetKeptPhotos();
    activate(null);
  };

  const activate = (next: Session | null) => {
    setAuth(next?.token, () => {
      // The session expired or was revoked: back to the login screen, saying why.
      showToast(he.errors.sessionExpired);
      forget();
    });
    setSession(next);
  };

  useEffect(() => {
    // An unreadable or corrupt session signs out rather than leaving the app blank.
    void AsyncStorage.getItem(SESSION_KEY)
      .then((raw) => (raw ? (JSON.parse(raw) as Session) : null))
      .catch(() => null)
      .then(activate);
    // Once, on launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signIn = async ({ token, user }: AuthResult) => {
    const next = { token, me: { userId: user.id, name: user.name } };
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(next));
    // Another user's cached trips must never show.
    queryClient.clear();
    clearDrafts();
    activate(next);
  };

  const signOut = async () => {
    await endSession().catch(() => {});
    forget();
  };

  if (session === undefined) return <Loader line={he.states.boot} />;
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
      onSuccess={refetchRestored}
    >
      <Context.Provider value={{ me: session?.me, signIn, signOut }}>{children}</Context.Provider>
    </PersistQueryClientProvider>
  );
}

export function useSession(): SessionContext {
  const session = useContext(Context);
  if (!session) throw new Error('useSession outside StoreProvider');
  return session;
}

/** The signed-in user. Only call under the `(app)` group, which guarantees one. */
export function useMe(): Me {
  const { me } = useSession();
  if (!me) throw new Error('useMe without a signed-in user');
  return me;
}
