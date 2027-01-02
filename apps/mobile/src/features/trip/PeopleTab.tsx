import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Switch } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { Card, ListGroup } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { showToast } from '@/components/Toast';
import { he, headcount, removeWarning } from '@/i18n/he';
import { aloud } from '@/lib/aloud';
import { isolate, ltr, startsLtr } from '@/lib/bidi';
import { formatRange } from '@/lib/dates';
import { testId } from '@/lib/testId';
import type { Action } from '@/state/reducer';
import { awaitAnswer, useExitTrip, useTripAction } from '@/state/trips';
import type { TripData, TripMember } from '@/state/types';
import { colors, space, type } from '@/theme';

import { Companions } from './CompanionsRow';
import { toAvatar, type TripView } from './derive';
import { splitSetting } from './peopleSplit';
import { MEETUP_KEY, STAY_KEY } from './reveal';
import { RevealTarget } from './RevealTarget';
import { canSetCompanions, namedAloud, type RidesView } from './rides';
import { hasStay } from './stay';
import { AlbumSection, CalendarButton, hasMeetup, MeetupSection, StaySection } from './TripLinks';

/** A confirm pressed sooner than this after its question appeared is a double tap, not an answer. */
const READ_MS = 500;

export function PeopleTab({
  data,
  view,
  rides,
  me,
  ended,
  live,
  onCompanions,
  onInvite,
}: {
  data: TripData;
  view: TripView;
  rides: RidesView | undefined;
  me: string;
  /** The trip is over. */
  ended: boolean;
  /** Whether my count is the one read out when it changes. */
  live: boolean;
  onCompanions: () => void;
  /** Opens the invite sheet. */
  onInvite: () => void;
}) {
  const act = useTripAction(data.trip.id);
  const narrow = useWindowDimensions().width < 360;
  // Once touched, the stepper stays at 0 too, so it doesn't vanish under the finger.
  const [stepper, setStepper] = useState(false);
  // What's open: `leave`, or `${what}:${userId}`, where `menu` is a member's options, `role` and
  // `remove` their questions, and `decline` a pending row's button armed by a first tap.
  const [confirming, setConfirming] = useState<string>();
  // Whether what's open has been up long enough to have been read.
  const read = useRef(false);
  useEffect(() => {
    read.current = false;
    const timer = setTimeout(() => (read.current = true), READ_MS);
    return () => clearTimeout(timer);
  }, [confirming]);
  const organizer = view.memberById.get(me)?.role === 'organizer';
  const exit = useExitTrip(data.trip.id);
  // The only organizer can't leave: the trip would have no one to run it (the API checks too).
  const onlyOrganizer = organizer && view.active.filter((m) => m.role === 'organizer').length === 1;
  const pending = data.members.filter((m) => m.status === 'pending');
  // So the people I bring are in sight in a large group too.
  const mineFirst = [...view.active].sort(
    (a, b) => Number(b.userId === me) - Number(a.userId === me),
  );
  const split = splitSetting(data);
  const setSplit = (on: boolean) => act({ type: 'setSplitByPeople', on });

  // A member's menu and questions close for good once I'm not an organizer, they're not active, or
  // someone else already gave them the role in question.
  const [what, whom, newRole] = confirming?.split(':') ?? [];
  const asked = view.active.find((m) => m.userId === whom);
  if (
    (what === 'menu' || what === 'role' || what === 'remove') &&
    (!organizer || !asked || asked.role === newRole)
  ) {
    setConfirming(undefined);
  }

  const setRole = (userId: string, role: TripMember['role']) => {
    const action: Action = { type: 'setRole', userId, role };
    const who = view.displayNameOf(userId);
    awaitAnswer(action, {
      onSaved: () =>
        showToast(role === 'organizer' ? he.people.madeOrganizer(who) : he.people.madeMember(who)),
      // `useTripAction` shows the error.
      onError: () => {},
    });
    act(action);
    setConfirming(undefined);
  };

  const taken = (userId: string) => {
    const ids = new Set(data.claims.filter((c) => c.userId === userId).map((c) => c.itemId));
    const mine = view.items.filter((i) => ids.has(i.id));
    const bring = mine.filter((i) => i.list === 'bring').length;
    const buy = mine.filter((i) => i.list === 'buy').length;
    const parts = [bring > 0 && he.people.bring(bring), buy > 0 && he.people.buy(buy)];
    return parts.filter(Boolean).join(', ') || he.people.noItems;
  };

  /** A button that asks once more before `run`. */
  const confirmButton = (
    action: string,
    userId: string,
    label: string,
    confirmLabel: string,
    run: () => void,
  ) => {
    const armed = confirming === `${action}:${userId}`;
    return (
      <PillButton
        label={armed ? confirmLabel : label}
        variant={armed ? 'danger' : 'quiet'}
        size="sm"
        onPress={() => {
          if (!armed) return setConfirming(`${action}:${userId}`);
          run();
          setConfirming(undefined);
        }}
      />
    );
  };

  /** A member's name, "+n" for who comes with them, and the organizer badge. */
  const name = (m: TripMember, n = 0) => {
    const who = view.nameOf(m.userId);
    // One element for a screen reader.
    const spoken = n === 0 ? {} : aloud(namedAloud(who, n));
    return (
      <View style={[styles.nameRow, styles.wrapping]}>
        <View style={styles.who} {...spoken}>
          {n > 0 ? (
            // One text, so the count stays beside the last word of a name that wraps. Each keeps its
            // own direction, so an English name doesn't take the count to its other side.
            <Text style={[styles.name, styles.shrink, styles.rtl]}>
              {`${isolate(who)}\u00a0${ltr(`+${n}`)}`}
            </Text>
          ) : (
            <Text style={[styles.name, styles.shrink, startsLtr(who) ? styles.ltr : styles.rtl]}>
              {who}
            </Text>
          )}
        </View>
        {m.role === 'organizer' && <Text style={styles.badge}>{he.people.organizer}</Text>}
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      {/* People first: who waits for an answer, then who's coming and who comes with me. */}
      {organizer && pending.length > 0 && (
        <ListGroup title={he.people.pending}>
          {pending.map((m) => (
            <View key={m.userId} style={styles.person}>
              <Avatar person={toAvatar(m)} size={44} />
              <View style={styles.personBody}>{name(m)}</View>
              <PillButton
                label={he.people.approve}
                size="sm"
                {...testId('people-approve')}
                onPress={() => act({ type: 'approveMember', userId: m.userId })}
              />
              {confirmButton('decline', m.userId, he.people.decline, he.people.confirmDecline, () =>
                act({ type: 'declineMember', userId: m.userId }),
              )}
            </View>
          ))}
        </ListGroup>
      )}

      <ListGroup title={headcount(view.activeIds.length, rides?.extra ?? 0)}>
        {mineFirst.map((m) => {
          const who = view.displayNameOf(m.userId);
          const manageable = organizer && m.userId !== me;
          const menu = confirming === `menu:${m.userId}`;
          const removing = confirming === `remove:${m.userId}`;
          const promoting = m.role !== 'organizer';
          const question = `role:${m.userId}:${promoting ? 'organizer' : 'member'}`;
          const changing = confirming === question;
          const open = menu || changing || removing;
          const roleOption = promoting ? he.people.makeOrganizer : he.people.makeMember;
          return (
            <View key={m.userId} style={styles.member}>
              <View style={styles.person}>
                <Avatar person={toAvatar(m)} size={44} />
                <View style={styles.personBody}>
                  {name(m, rides?.companions?.[m.userId])}
                  <Text style={styles.chipText}>{taken(m.userId)}</Text>
                </View>
                {manageable && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={he.people.options(who)}
                    accessibilityState={{ expanded: open }}
                    onPress={() => setConfirming(open ? undefined : `menu:${m.userId}`)}
                    style={[styles.more, open && styles.moreOpen]}
                    {...testId('people-menu')}
                  >
                    <Icon name="more" strokeWidth={3} color={colors.inkMuted} />
                  </Pressable>
                )}
              </View>
              {m.userId === me && canSetCompanions(rides, ended) && (
                // Under my name. On a narrow phone the indent leaves the words too little room.
                <View style={!narrow && styles.indent}>
                  <Companions
                    idPrefix="people-companions"
                    live={live}
                    rides={rides!}
                    view={view}
                    act={act}
                    stepper={stepper}
                    onUse={() => {
                      setStepper(true);
                      onCompanions();
                    }}
                  />
                </View>
              )}
              {menu && (
                <View style={[styles.confirm, styles.menu]}>
                  <PillButton
                    label={roleOption}
                    accessibilityLabel={he.people.optionLabel(who, roleOption)}
                    variant="quiet"
                    size="sm"
                    {...testId('people-role')}
                    onPress={() => setConfirming(question)}
                  />
                  <PillButton
                    label={he.people.removeFromTrip}
                    accessibilityLabel={he.people.optionLabel(who, he.people.removeFromTrip)}
                    variant="quiet"
                    size="sm"
                    {...testId('people-remove')}
                    onPress={() => setConfirming(`remove:${m.userId}`)}
                  />
                </View>
              )}
              {changing && (
                <View style={styles.confirm}>
                  <Text
                    style={styles.text}
                    accessibilityRole="alert"
                    {...testId('people-role-warning')}
                  >
                    {promoting
                      ? he.people.makeOrganizerWarning(who)
                      : he.people.makeMemberWarning(who)}
                  </Text>
                  <View style={[styles.actions, styles.wrapping]}>
                    <PillButton
                      label={
                        promoting ? he.people.confirmMakeOrganizer : he.people.confirmMakeMember
                      }
                      variant={promoting ? 'soft' : 'danger'}
                      size="sm"
                      {...testId('people-role-confirm')}
                      onPress={() => {
                        if (read.current) setRole(m.userId, promoting ? 'organizer' : 'member');
                      }}
                    />
                    <PillButton
                      label={he.profile.cancel}
                      variant="quiet"
                      size="sm"
                      onPress={() => setConfirming(undefined)}
                    />
                  </View>
                </View>
              )}
              {/* Removing asks first, saying what they owe or are owed: they lose access to it. */}
              {removing && (
                <View style={styles.confirm}>
                  <Text
                    style={styles.text}
                    accessibilityRole="alert"
                    {...testId('people-remove-warning')}
                  >
                    {removeWarning(who, data.balances[m.userId] ?? 0)}
                  </Text>
                  <View style={[styles.actions, styles.wrapping]}>
                    <PillButton
                      label={he.people.confirmRemove}
                      variant="danger"
                      size="sm"
                      {...testId('people-remove-confirm')}
                      onPress={() => {
                        if (!read.current) return;
                        act({ type: 'removeMember', userId: m.userId });
                        showToast(he.people.removed(who));
                        setConfirming(undefined);
                      }}
                    />
                    <PillButton
                      label={he.profile.cancel}
                      variant="quiet"
                      size="sm"
                      onPress={() => setConfirming(undefined)}
                    />
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </ListGroup>

      <Card>
        <View style={styles.texts}>
          <Text style={styles.title}>{he.people.inviteTitle}</Text>
          <Text style={styles.text}>{he.people.inviteText}</Text>
        </View>
        <PillButton
          label={he.trip.invite}
          variant="soft"
          wide
          icon={<Icon name="userPlus" size={18} color={colors.primaryStrong} />}
          {...testId('people-invite')}
          onPress={onInvite}
        />
      </Card>

      {/* Also after the trip: expenses added late still follow it. */}
      {split !== undefined &&
        (organizer ? (
          <Card>
            {/* The whole row toggles; the switch stays the one control screen readers and Tab
                reach, as in the item form. */}
            <Pressable
              onPress={() => setSplit(!split)}
              accessible={false}
              tabIndex={-1}
              style={styles.splitRow}
              {...testId('people-split')}
            >
              <View style={[styles.texts, styles.grow]}>
                <Text style={styles.title}>{he.people.splitTitle}</Text>
                <Text style={styles.text}>{he.people.splitText}</Text>
              </View>
              <Switch
                value={split}
                onChange={setSplit}
                label={he.people.splitTitle}
                testID="people-split-switch"
              />
            </Pressable>
          </Card>
        ) : (
          split && (
            <Text style={styles.text} {...testId('people-split-note')}>
              {he.people.splitOnNote}
            </Text>
          )
        ))}

      {/* Then the trip itself: its name and dates, which organizers edit. */}
      {organizer && (
        <Card gap={space[3]}>
          <View style={styles.nameRow}>
            <Icon name="calendar" size={20} color={colors.inkMuted} />
            <Text style={[styles.title, styles.grow]}>{he.renameTrip.title}</Text>
            <PillButton
              label={he.links.edit}
              accessibilityLabel={he.renameTrip.edit}
              variant="quiet"
              size="sm"
              icon={<Icon name="pencil" size={16} color={colors.inkMuted} />}
              {...testId('trip-rename-edit')}
              onPress={() =>
                router.push({
                  pathname: '/trips/[tripId]/rename',
                  params: { tripId: data.trip.id },
                })
              }
            />
          </View>
          <View style={styles.texts}>
            <Text style={styles.name} {...testId('trip-details-name')}>
              {data.trip.name}
            </Text>
            <Text style={styles.text}>{formatRange(data.trip.startsOn, data.trip.endsOn)}</Text>
          </View>
        </Card>
      )}

      {organizer && (
        <PillButton
          label={he.cover.change}
          variant="quiet"
          icon={<Icon name="image" size={18} color={colors.inkMuted} />}
          {...testId('trip-cover-edit')}
          onPress={() =>
            router.push({ pathname: '/trips/[tripId]/cover', params: { tripId: data.trip.id } })
          }
        />
      )}

      {/* The rows on the trip's cards open the tab at these two. */}
      {/* Only what shows something: an empty target would still take the gap between sections. */}
      {(organizer || hasMeetup(data.trip)) && (
        <RevealTarget id={MEETUP_KEY}>
          <MeetupSection trip={data.trip} organizer={organizer} />
        </RevealTarget>
      )}
      {!!data.trip.stay && (organizer || hasStay(data.trip.stay)) && (
        <RevealTarget id={STAY_KEY}>
          <StaySection trip={data.trip} organizer={organizer} />
        </RevealTarget>
      )}
      <CalendarButton trip={data.trip} />
      <AlbumSection trip={data.trip} organizer={organizer} />

      {onlyOrganizer ? (
        <Text style={styles.text}>
          {view.active.length > 1 ? he.leaveTrip.onlyOrganizer : he.leaveTrip.lastOrganizer}
        </Text>
      ) : confirming === 'leave' ? (
        <Card gap={space[3]}>
          <Text style={styles.text} accessibilityRole="alert">
            {he.leaveTrip.warning}
          </Text>
          <View style={styles.actions}>
            <PillButton
              label={he.leaveTrip.confirm}
              variant="danger"
              disabled={exit.isPending}
              {...testId('trip-leave-confirm')}
              onPress={() => exit.mutate()}
            />
            {/* Once sent it can't be called back, even while it waits for earlier changes. */}
            {!exit.isPending && (
              <PillButton
                label={he.profile.cancel}
                variant="quiet"
                onPress={() => setConfirming(undefined)}
              />
            )}
          </View>
        </Card>
      ) : (
        <PillButton
          label={he.leaveTrip.action}
          variant="quiet"
          {...testId('trip-leave')}
          onPress={() => setConfirming('leave')}
        />
      )}

      {organizer && (
        <PillButton
          label={he.deleteTrip.action}
          variant="danger"
          icon={<Icon name="trash" size={18} color={colors.brandStrong} />}
          {...testId('trip-delete')}
          onPress={() =>
            router.push({ pathname: '/trips/[tripId]/delete', params: { tripId: data.trip.id } })
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[4] },
  actions: { flexDirection: 'row', gap: space[2] },
  texts: { gap: space[1] },
  grow: { flex: 1 },
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  title: { ...type.row, color: colors.ink },
  text: { ...type.caption, color: colors.inkMuted },
  member: { gap: space[2] },
  confirm: { gap: space[2], paddingStart: 44 + space[3] },
  indent: { paddingStart: 44 + space[3] },
  menu: { alignItems: 'flex-start' },
  more: {
    width: space.touch,
    height: space.touch,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreOpen: { backgroundColor: colors.ground },
  wrapping: { flexWrap: 'wrap' },
  // On the web, a long name without spaces only breaks when it may be narrower than itself.
  shrink: { flexShrink: 1, minWidth: 0 },
  person: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: space.touch },
  personBody: { flex: 1, gap: space[1] },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  who: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[1],
    flexShrink: 1,
    minWidth: 0,
  },
  name: { ...type.row, color: colors.ink },
  // Without the alignment, the browser moves a wrapped English name away from its avatar. Only on
  // the web: a phone set to right-to-left may swap left and right itself.
  ltr: { writingDirection: 'ltr', ...(Platform.OS === 'web' && { textAlign: 'right' as const }) },
  rtl: { writingDirection: 'rtl' },
  badge: {
    ...type.caption,
    flexShrink: 0,
    paddingHorizontal: space[2],
    borderRadius: 999,
    backgroundColor: colors.ground,
    color: colors.inkMuted,
    overflow: 'hidden',
  },
  chipText: { ...type.caption, color: colors.inkMuted },
});
