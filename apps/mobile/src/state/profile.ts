import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { parseResponse, type InferRequestType, type InferResponseType } from 'hono/client';

import { showToast } from '@/components/Toast';
import { he } from '@/i18n/he';
import { api, statusOf } from '@/lib/api';

import { pickAvatar, uploadAvatar } from './avatar';
import { reloadTrips, seenInTrips } from './myTrips';
import { useMe, useSession } from './store';

/** GET /me: the profile, and whether the user is a guest or signed in with Google. */
export type Profile = InferResponseType<typeof api.me.$get, 200>;
export type ProfileChanges = InferRequestType<typeof api.me.$patch>['json'];

/** Per user, so linking Google (a new user id) loads the account's profile. */
const meKey = (userId: string) => ['me', userId] as const;

export function useProfile() {
  const { userId } = useMe();
  return useQuery({ queryKey: meKey(userId), queryFn: () => parseResponse(api.me.$get()) });
}

/**
 * Whether items show their picture: the profile's setting, on until it loads (and for an account
 * that never chose), so the picture doesn't blink in and out as the profile arrives.
 */
export const useShowItemIcons = () => useProfile().data?.showItemIcons ?? true;

/** Saves profile changes, showing them at once; a rejected change rolls back with a toast. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const key = meKey(useMe().userId);
  return useMutation({
    mutationFn: (json: ProfileChanges) => parseResponse(api.me.$patch({ json })),
    onMutate: async (changes) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Profile>(key);
      if (previous) queryClient.setQueryData<Profile>(key, { ...previous, ...changes });
      return { previous };
    },
    onError: (_error, _changes, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      showToast(he.errors.failed, 'error');
    },
    onSuccess: (profile, changes) => {
      queryClient.setQueryData(key, profile);
      if (seenInTrips(changes)) reloadTrips(queryClient);
    },
  });
}

/**
 * Changing the profile photo: `change` picks one and uploads it, `remove` goes back to the
 * Google picture or the initial. Trip screens then reload, with the new photo on them.
 */
export function useAvatar() {
  const queryClient = useQueryClient();
  const key = meKey(useMe().userId);
  const onSuccess = (profile: Profile | undefined) => {
    if (!profile) return;
    queryClient.setQueryData(key, profile);
    reloadTrips(queryClient);
  };
  const change = useMutation({
    // Both fail at once with no signal, rather than waiting with the button busy.
    networkMode: 'always',
    mutationFn: async () => {
      const uri = await pickAvatar();
      return uri ? uploadAvatar(uri) : undefined;
    },
    onSuccess,
    onError: () => showToast(he.profile.photoFailed, 'error'),
  });
  const remove = useMutation({
    networkMode: 'always',
    mutationFn: () => parseResponse(api.me.avatar.$delete()),
    onSuccess,
    onError: () => showToast(he.errors.failed, 'error'),
  });
  return { change, remove, busy: change.isPending || remove.isPending };
}

/**
 * Deletes the account (DELETE /me), then signs out here: the server already ended every session.
 * Refused while the user is in a trip.
 */
export function useDeleteAccount() {
  const { signOut } = useSession();
  return useMutation({
    // Fails at once with no signal: an account must not be deleted later, out of sight.
    networkMode: 'always',
    mutationFn: () => parseResponse(api.me.$delete()),
    onSuccess: async () => {
      // The (app) layout then redirects to the login screen.
      await signOut();
      showToast(he.profile.deleteAccountDone);
    },
    onError: (error) =>
      showToast(
        statusOf(error) === 409 ? he.profile.deleteAccountInTrip : he.errors.failed,
        'error',
      ),
  });
}
