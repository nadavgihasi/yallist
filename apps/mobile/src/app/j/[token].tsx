import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PERSON_NAME_MAX } from '@yallist/domain';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AvatarStack } from '@/components/Avatar';
import { Callout } from '@/components/Callout';
import { Cover } from '@/components/Cover';
import { EmptyState, StateScreen } from '@/components/EmptyState';
import { TextField } from '@/components/Fields';
import { Loader } from '@/components/Loader';
import { PillButton } from '@/components/PillButton';
import { showToast } from '@/components/Toast';
import { GoogleButton } from '@/features/auth/GoogleButton';
import { JoinPicks } from '@/features/join/JoinPicks';
import { andMore, headcountOf, he, joiningAs, missingItems } from '@/i18n/he';
import { initial } from '@/features/trip/derive';
import { signInAsGuest, signInWithGoogle, statusOf, type AuthResult } from '@/lib/api';
import { rtl } from '@/lib/bidi';
import { countdown, formatRange } from '@/lib/dates';
import { inviteToken, takenName, whoIsIn } from '@/lib/invite';
import { keepPicks, pickLines, type Offered, type Pick, type PickOutcome } from '@/lib/joinPicks';
import { testId } from '@/lib/testId';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { takePicks } from '@/state/split';
import { useSession } from '@/state/store';
import { joinTrip, tripsKey, useInvite } from '@/state/trips';
import { avatarSize, colors, layout, space, surface, type } from '@/theme';

type Preview = NonNullable<ReturnType<typeof useInvite>['data']>;

/** What can be ticked: nothing once the trip is over, or on an API from before picking. */
const offeredIn = (trip: Preview | undefined): Offered[] => {
  if (!trip || countdown(trip.startsOn, trip.endsOn).phase === 'after') return [];
  return (trip as { picks?: Offered[] }).picks ?? [];
};

/** Invite links land here (JoinV2): a preview anyone can see, then sign in and join. */
export default function Join() {
  const token = inviteToken(useLocalSearchParams<{ token: string }>().token);
  const { me, signIn } = useSession();
  const queryClient = useQueryClient();
  const invite = useInvite(token);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  // Beside `busy`, which a fast double tap gets past: two guests would sign in.
  const sending = useRef(false);
  const [chosen, setChosen] = useState<Pick[]>([]);
  // The page as it was when join was pressed: signing in clears the preview, and the one that
  // comes back may say "already in" before the picks are taken.
  const [attempt, setAttempt] = useState<{
    trip: Preview;
    guest: boolean;
    userId?: string;
    mayHold: boolean;
  }>();
  // Whether we've asked "is that you?" about the typed name.
  const [asked, setAsked] = useState(false);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const reduced = useReducedMotion();
  const [state, setState] = useState<'pending' | 'removed'>();
  // A signed-in visitor's place in the trip, from the preview.
  const membership = invite.data?.membership;
  const pending = state === 'pending' || membership?.status === 'pending';

  // Waiting for an organizer: asking again is harmless and says when we're in.
  const recheck = useQuery({
    queryKey: ['join', token],
    queryFn: () => joinTrip(token),
    enabled: pending,
    // Stops once declined (403): the page says so instead.
    refetchInterval: (query) => (statusOf(query.state.error) === 403 ? false : 10_000),
    // While they switch to WhatsApp to nudge the organizer, too.
    refetchIntervalInBackground: true,
    gcTime: 0,
  });

  /**
   * To the trip; `joined` when we just got in, so it asks once who comes along and what we'll
   * bring, or says what became of what we ticked (`picked`).
   */
  const open = (tripId: string, joined = false, picked?: PickOutcome) => {
    void queryClient.invalidateQueries({ queryKey: tripsKey });
    router.replace({
      pathname: '/trips/[tripId]',
      params: { tripId, ...(joined && { joined: '1' }), ...(picked && { picked }) },
    });
  };

  const approvedTrip = recheck.data?.status === 'active' ? recheck.data.tripId : undefined;
  // Once, when an organizer approves.
  useEffect(() => {
    if (approvedTrip) open(approvedTrip, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `open` is new every render
  }, [approvedTrip]);

  /** In: takes what was ticked, then opens the trip. */
  const enter = async (
    tripId: string,
    trip: Preview,
    userId: string | undefined,
    mayHold: boolean,
  ) => {
    const offered = offeredIn(trip);
    const lines = userId ? pickLines(keepPicks(chosen, offered), offered, userId) : [];
    open(tripId, true, lines.length > 0 ? await takePicks(tripId, lines, mayHold) : undefined);
  };

  // Opening the link to a trip we're already in goes straight to it (#125), once joining here is
  // over: it opens the trip itself, unless only its answer got lost.
  const memberOf = membership?.status === 'active' ? membership.tripId : undefined;
  useEffect(() => {
    if (!memberOf || sending.current) return;
    if (attempt?.userId) {
      sending.current = true;
      void enter(memberOf, attempt.trip, attempt.userId, attempt.mayHold);
      return;
    }
    showToast(he.join.alreadyIn);
    open(memberOf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `open` and `enter` are new every render
  }, [memberOf, busy]);

  // `mayHold`: with Google we may turn out to be in the trip already, holding things.
  const join = async (signingIn?: () => Promise<AuthResult>, mayHold = false) => {
    const trip = invite.data;
    if (sending.current || !trip) return;
    sending.current = true;
    setBusy(true);
    const stop = () => {
      sending.current = false;
      setBusy(false);
    };
    let userId = me?.userId;
    setAttempt({ trip, guest: !me, userId, mayHold });
    try {
      if (signingIn) {
        const result = await signingIn();
        userId = result.user.id;
        await signIn(result);
        setAttempt({ trip, guest: !me, userId, mayHold });
      }
    } catch {
      stop();
      return showToast(he.errors.signIn, 'error');
    }
    try {
      const result = await joinTrip(token);
      if (result.status === 'active') return await enter(result.tripId, trip, userId, mayHold);
      // An organizer approves first now: what was ticked waits for nobody.
      setChosen([]);
      setAttempt(undefined);
      setState('pending');
    } catch (error) {
      const status = statusOf(error);
      if (status === 403) setState('removed');
      // 401: the session expired; the store says so and this page asks for a name again.
      else if (status !== 401) showToast(he.errors.failed, 'error');
    }
    stop();
  };
  const taken = takenName(invite.data?.members.map((m) => m.name) ?? [], name);
  // The question pushes the button off a small screen: bring both into view, once, and only when
  // a double tap is over, or its second tap would land on the button and join.
  const asking = asked && !!taken;
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => page.current?.scrollToEnd({ animated: !reduced }), 600);
    return () => clearTimeout(timer);
  }, [asking, reduced]);
  const joinAsGuest = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (taken && !asked) return setAsked(true);
    void join(() => signInAsGuest(trimmed));
  };

  const trip = busy && attempt ? attempt.trip : invite.data;
  if (!trip ? invite.isPending : !busy && memberOf) return <Loader line={he.states.joinLoading} />;

  const leave = {
    label: me ? he.join.toTrips : he.join.toStart,
    onPress: () => router.replace('/'),
  };
  if (!trip) {
    return (statusOf(invite.error) ?? 500) < 500 ? (
      <StateScreen
        spot="signpost"
        title={he.join.invalid}
        text={he.join.invalidText}
        actions={[leave]}
      />
    ) : (
      <StateScreen
        spot="noSignal"
        {...he.states.offline}
        actions={[{ label: he.errors.retry, onPress: () => void invite.refetch() }, leave]}
      />
    );
  }
  if (state === 'removed' || statusOf(recheck.error) === 403)
    return (
      <StateScreen
        spot="signpost"
        title={he.join.removed}
        text={he.join.removedText}
        actions={[leave]}
      />
    );

  if (pending)
    return (
      <View style={styles.screen} accessibilityLiveRegion="polite">
        <EmptyState
          spot="tentDoor"
          title={he.join.pendingTitle}
          text={he.join.pendingText(trip.name)}
          actions={[
            {
              label: recheck.isFetching ? he.join.checking : he.join.checkNow,
              onPress: () => void recheck.refetch(),
              testID: 'join-check',
            },
            leave,
          ]}
        />
        <Callout title={he.states.tip} text={he.join.pendingTip} />
      </View>
    );

  const offered = offeredIn(trip);
  const picks = keepPicks(chosen, offered);
  const joinLabel = busy
    ? he.join.joining
    : picks.length > 0
      ? he.join.joinWith(picks.length)
      : he.join.join;
  // While joining as a guest the form stays, though signing in already made us someone.
  const asGuest = busy && attempt ? attempt.guest : !me;

  return (
    <ScrollView
      ref={page}
      contentContainerStyle={styles.screen}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.kicker}>{he.join.invited}</Text>
      <View style={[styles.card, styles.invite]}>
        <Cover
          scene={trip.cover}
          style={styles.cover}
          testID={`join-cover-${trip.cover}`}
          horizon
        />
        <Text style={styles.name} accessibilityRole="header">
          {trip.name}
        </Text>
        <Text style={styles.meta}>
          {formatRange(trip.startsOn, trip.endsOn)} ·{' '}
          {/* In one piece: at 320px the line breaks before it. */}
          {headcountOf(trip.memberCount, trip.peopleCount).replaceAll(' ', '\u00a0')}
        </Text>
        {trip.members.length > 0 && (
          <View style={styles.members} {...testId('join-members')}>
            <AvatarStack
              people={trip.members.map((m) => ({ initial: initial(m.name), color: m.color }))}
              max={5}
              size={avatarSize.md}
            />
            <Text style={[styles.meta, styles.names]}>
              {whoIsIn(
                trip.members.map((m) => m.name),
                trip.memberCount,
              )}
            </Text>
          </View>
        )}
        {trip.missingCount > 0 && (
          <View style={styles.missing}>
            <Text style={styles.missingTitle}>{missingItems(trip.missingCount)}</Text>
            {offered.length > 0 ? (
              <JoinPicks
                offered={offered}
                picks={picks}
                more={trip.missingCount - offered.length}
                disabled={busy}
                onChange={setChosen}
              />
            ) : (
              <Text style={styles.meta}>
                {/* Each name isolated, so `סוללות AA, Tent גדול` keeps its order. */}
                {(trip.missingCount > trip.missingItems.length
                  ? [
                      ...trip.missingItems.map(rtl),
                      andMore(trip.missingCount - trip.missingItems.length),
                    ]
                  : trip.missingItems.map(rtl)
                ).join(', ')}
              </Text>
            )}
          </View>
        )}
      </View>

      {!asGuest ? (
        <>
          <PillButton
            once
            label={joinLabel}
            size="lg"
            wide
            disabled={busy}
            {...testId('join-submit')}
            onPress={() => join()}
          />
          {me && <Text style={styles.note}>{joiningAs(me.name)}</Text>}
        </>
      ) : (
        <>
          <View style={styles.card}>
            <TextField
              label={he.join.nameLabel}
              value={name}
              onChangeText={(text) => {
                setName(text);
                setAsked(false);
              }}
              onSubmitEditing={joinAsGuest}
              placeholder={he.login.namePlaceholder}
              maxLength={PERSON_NAME_MAX}
              returnKeyType="go"
              {...testId('join-name')}
            />
          </View>
          {asked && taken && (
            <View accessibilityLiveRegion="polite" {...testId('join-same-name')}>
              <Callout title={he.join.sameNameTitle(taken)} text={he.join.sameNameText} />
            </View>
          )}
          <PillButton
            once
            label={asked && taken && !busy ? he.join.notMe : joinLabel}
            size="lg"
            wide
            disabled={!name.trim() || busy}
            {...testId('join-submit')}
            onPress={joinAsGuest}
          />
          <Text style={styles.note}>{he.join.noAccount}</Text>
          <GoogleButton onIdToken={(idToken) => void join(() => signInWithGoogle(idToken), true)} />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // One column, centered on wide screens.
  screen: {
    width: '100%',
    maxWidth: layout.contentMax,
    alignSelf: 'center',
    padding: space.screen,
    paddingTop: 64,
    gap: space[4],
  },
  kicker: { ...type.action, color: colors.inkMuted },
  card: { ...surface, padding: space[5], gap: space[2] },
  // The cover runs edge to edge across the card's top.
  invite: { overflow: 'hidden' },
  cover: { height: 120, margin: -space[5], marginBottom: space[2] },
  name: { ...type.headline, color: colors.ink },
  meta: { ...type.caption, color: colors.inkMuted },
  members: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: space[1] },
  // Hebrew order even when the first name is Latin (`Dana ונועה כבר בטיול`).
  names: { flex: 1, writingDirection: 'rtl' },
  missing: { gap: space[1], marginTop: space[2] },
  missingTitle: { ...type.row, color: colors.ink },
  note: { ...type.caption, color: colors.inkMuted, textAlign: 'center' },
});
