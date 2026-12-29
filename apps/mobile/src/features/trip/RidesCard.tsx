import { seatsTaken, type Car } from '@yallist/domain';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Avatar, type AvatarPerson } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { showToast } from '@/components/Toast';
import { he, joinNames } from '@/i18n/he';
import { isolate, ltr, startsLtr } from '@/lib/bidi';
import { countdown } from '@/lib/dates';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { Action } from '@/state/reducer';
import { awaitAnswer, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { avatarSize, colors, radius, space, type } from '@/theme';

import { Companions } from './CompanionsRow';
import type { TripView } from './derive';
import {
  canSetCompanions,
  freeSeats,
  named,
  namedAloud,
  offersFirstCar,
  ridesShareText,
  ridesShown,
  ridesStatus,
  type RidesView,
} from './rides';

/**
 * Who goes with whom: one row with where I stand, which opens on who comes with me, the cars,
 * their free seats and who has no ride. After the trip it only tells who went.
 */
export function RidesCard({
  data,
  view,
  rides,
  me,
  now,
  open,
  onToggle,
  control,
  live,
  onCompanions,
  brief = false,
  offered = false,
}: {
  data: TripData;
  view: TripView;
  rides: RidesView | undefined;
  me: string;
  now: string;
  open: boolean;
  onToggle: () => void;
  /** False while the welcome card asks who comes with me. */
  control: boolean;
  /** Whether my count is the one read out when it changes. */
  live: boolean;
  onCompanions: () => void;
  /** Under the today or the plan card, whose ride row already says the status. */
  brief?: boolean;
  /** The row above has the button that offers the first car: the plan card's, not the today card's. */
  offered?: boolean;
}) {
  const act = useTripAction(data.trip.id);
  const narrow = useWindowDimensions().width < 360;
  const ended = countdown(data.trip.startsOn, data.trip.endsOn, now).phase === 'after';
  // Once touched, the stepper stays at 0 too, so it doesn't vanish under the finger.
  const [stepper, setStepper] = useState(false);
  if (!rides || !ridesShown(rides, view, ended)) return null;

  const { cars, state, fits } = rides;
  const status = ridesStatus(rides, view, ended);
  const title = ended ? he.rides.titleAfter : he.rides.title;
  const offer = () =>
    router.push({ pathname: '/trips/[tripId]/car', params: { tripId: data.trip.id } });
  const toggles = cars.length > 0;
  const offers = offersFirstCar(rides, offered);
  const expanded = toggles && open;

  const texts = (
    <>
      {!narrow && <Icon name="car" color={colors.inkMuted} />}
      <View style={styles.texts}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {!brief && (
          <Text style={styles.status} numberOfLines={2} {...testId('rides-status')}>
            {status}
          </Text>
        )}
      </View>
    </>
  );

  return (
    <View {...testId('rides-card')}>
      <Card gap={space[3]} style={styles.card}>
        {toggles ? (
          // The whole row opens and closes the cars, so what looks like a button in it is not one.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={brief ? title : `${title} ${status}`}
            aria-expanded={open}
            onPress={onToggle}
            style={({ pressed }) => [styles.header, pressed && styles.pressed]}
            {...testId('rides-toggle')}
          >
            {texts}
            {!open && !ended && state === 'none' && fits ? (
              <View style={styles.choose}>
                <Text style={styles.chooseText}>{he.rides.choose}</Text>
              </View>
            ) : (
              <View style={[styles.chevron, open && styles.chevronOpen]}>
                <Icon name="chevronDown" size={20} color={colors.inkMuted} />
              </View>
            )}
          </Pressable>
        ) : !offers ? null : (
          <View style={styles.header}>
            {texts}
            <PillButton
              label={he.rides.offer}
              variant="soft"
              size="sm"
              onPress={offer}
              {...testId('rides-offer')}
            />
          </View>
        )}
        {control && canSetCompanions(rides, ended) && (expanded || !toggles) && (
          <Companions
            idPrefix="rides-companions"
            live={live}
            rides={rides}
            view={view}
            act={act}
            stepper={stepper}
            onUse={() => {
              setStepper(true);
              onCompanions();
            }}
          />
        )}
        {expanded && (
          <>
            {cars.map((car) => (
              <CarTile
                key={car.driverId}
                car={car}
                rides={rides}
                view={view}
                me={me}
                ended={ended}
                act={act}
                onEdit={offer}
                onFuel={() =>
                  router.push({
                    pathname: '/trips/[tripId]/expenses/new',
                    params: { tripId: data.trip.id, car: car.driverId },
                  })
                }
              />
            ))}
            {!ended && (
              <Footer data={data} rides={rides} view={view} me={me} act={act} onOffer={offer} />
            )}
          </>
        )}
      </Card>
    </View>
  );
}

function CarTile({
  car,
  rides,
  view,
  me,
  ended,
  act,
  onEdit,
  onFuel,
}: {
  car: Car;
  rides: RidesView;
  view: TripView;
  me: string;
  ended: boolean;
  act: (action: Action) => void;
  onEdit: () => void;
  onFuel: () => void;
}) {
  const { driverId, seats, riders, place, leavesAt } = car;
  const { companions, need, mine: myCompanions } = rides;
  const more = companions?.[driverId] ?? 0;
  const free = freeSeats(car, companions);
  const name = view.nameOf(driverId);
  const widest = Math.max(0, ...riders.map((id) => seatsWidth(1 + (companions?.[id] ?? 0))));
  const driver = view.displayNameOf(driverId);
  const drives = driverId === me;
  const label = he.rides.carLabel(
    drives ? undefined : driver,
    more,
    place,
    leavesAt,
    seatsTaken(car, companions),
    seats,
  );
  // On the web the tile is a group with the label; natively the driver's row reads it, as a
  // labelled parent would swallow the tile's button.
  const group = Platform.OS === 'web' ? ({ role: 'group', 'aria-label': label } as object) : {};
  const summary = Platform.OS === 'web' ? {} : { accessible: true, accessibilityLabel: label };

  /** Sends the change; `toast` once the API agreed to it. `useTripAction` shows a refusal. */
  const send = (action: Action, toast: () => void) => {
    awaitAnswer(action, { onSaved: toast, onError: () => {} });
    act(action);
  };

  let button = null;
  if (ended) button = null;
  else if (drives) {
    button = (
      <PillButton
        label={he.rides.edit}
        accessibilityLabel={he.rides.editLabel}
        variant="card"
        size="sm"
        icon={<Icon name="pencil" size={16} color={colors.ink} />}
        onPress={onEdit}
        style={styles.action}
        {...testId('rides-edit')}
      />
    );
  } else if (rides.state !== 'driving' && !riders.includes(me) && free > 0 && free < need) {
    // Plain text, not a dimmed button: it says why before any tap.
    button = (
      <View style={[styles.noRoom, styles.action]}>
        <Text style={styles.status} {...testId(`rides-noroom-${driverId}`)}>
          {he.rides.noRoom(need)}
        </Text>
      </View>
    );
  } else if (rides.state !== 'driving') {
    const mine = riders.includes(me);
    const full = !mine && free === 0;
    const moving = rides.state === 'seated';
    const { toasts } = he.rides;
    const join = () =>
      send({ type: 'setRide', ride: { kind: 'seat', driverId } }, () =>
        showToast((myCompanions ? toasts.joinedMany : toasts.joined)(driver), 'success'),
      );
    const leave = () =>
      send({ type: 'dropRide', kind: 'seat' }, () =>
        showToast(myCompanions ? toasts.leftMany : toasts.left),
      );
    const plus = myCompanions ? ` ${ltr(`+${myCompanions}`)}` : '';
    // One button whatever it says, so focus stays on it when the label changes.
    button = (
      <PillButton
        label={
          mine
            ? myCompanions
              ? he.rides.cancelSeats
              : he.rides.cancelSeat
            : full
              ? he.rides.full
              : `${moving ? he.rides.move : he.rides.join}${plus}`
        }
        accessibilityLabel={
          mine
            ? he.rides.cancelSeatLabel(driver)
            : full
              ? he.rides.fullLabel(driver)
              : (moving ? he.rides.moveLabel : he.rides.joinLabel)(driver, need)
        }
        variant={mine ? 'card' : 'soft'}
        size="sm"
        disabled={full}
        onPress={mine ? leave : join}
        style={styles.action}
        {...testId(mine ? `rides-leave-${driverId}` : `rides-join-${driverId}`)}
      />
    );
  }

  return (
    <View
      style={[styles.tile, car === rides.myCar && styles.myTile]}
      {...testId(`rides-car-${driverId}`)}
      {...group}
    >
      <View style={styles.driver} {...summary}>
        <Avatar person={view.avatarOf(driverId)} size={avatarSize.md} />
        <View style={styles.texts}>
          {/* The count is its own text, so a name cut short never takes it along. */}
          <View style={styles.name}>
            <Text
              style={[styles.title, styles.shrink, startsLtr(name) ? styles.ltr : styles.rtl]}
              numberOfLines={2}
            >
              {name}
            </Text>
            {more > 0 && <Text style={styles.title}>{ltr(`+${more}`)}</Text>}
          </View>
          {(place || leavesAt) && (
            <View style={styles.details}>
              {place && (
                <View style={styles.detail}>
                  {/* In a View, which doesn't shrink when the place wraps; on the web an svg does. */}
                  <View>
                    <Icon name="pin" size={14} color={colors.inkMuted} />
                  </View>
                  <Text style={[styles.status, styles.rtl, styles.shrink]} numberOfLines={2}>
                    {isolate(place)}
                  </Text>
                </View>
              )}
              {leavesAt && (
                <View style={styles.detail}>
                  <Icon name="clock" size={14} color={colors.inkMuted} />
                  <Text style={styles.status}>{ltr(leavesAt)}</Text>
                </View>
              )}
            </View>
          )}
        </View>
      </View>
      {(!ended || riders.length > 0) && (
        <View style={styles.seats}>
          {/* The label and the riders line say it; the circles only draw it. */}
          {/* No narrower than its widest capsule, or the button beside would be drawn over it. */}
          <View
            style={[styles.circles, { minWidth: widest }]}
            importantForAccessibility="no-hide-descendants"
            aria-hidden={true}
          >
            {/* After the trip nobody can take a free seat, so only the taken ones are drawn. */}
            {riders.map((id) => {
              const n = companions?.[id] ?? 0;
              const person = view.avatarOf(id);
              return n > 0 ? (
                <SeatCapsule key={id} person={person} companions={n} />
              ) : (
                <Avatar key={id} person={person} size={avatarSize.xs} ring={false} />
              );
            })}
            {Array.from({ length: ended ? 0 : free }, (_, i) => (
              <View key={i} style={styles.freeSeat} />
            ))}
          </View>
          {button}
        </View>
      )}
      {riders.length > 0 && (
        <Names line={he.rides.riders} ids={riders} view={view} companions={companions} />
      )}
      {/* For the people in the car, once someone rides along. It stays after the trip, which is
          when people settle. */}
      {riders.length > 0 && (drives || riders.includes(me)) && (
        <PillButton
          label={he.rides.fuel}
          accessibilityLabel={he.rides.fuelLabel(drives ? undefined : driver)}
          variant="card"
          size="sm"
          icon={<Icon name="receipt" size={16} color={colors.ink} />}
          onPress={onFuel}
          style={styles.fuel}
          {...testId(`rides-fuel-${driverId}`)}
        />
      )}
    </View>
  );
}

/** How wide `n` seats side by side are. */
const seatsWidth = (n: number) => n * avatarSize.xs + (n - 1) * space[1];

/** A rider and who comes with them, as one item as wide as their seats. */
function SeatCapsule({ person, companions }: { person: AvatarPerson; companions: number }) {
  return (
    <View style={[styles.capsule, { backgroundColor: person.color ?? colors.primary }]}>
      <Avatar person={person} size={avatarSize.xs} ring={false} />
      {Array.from({ length: companions }, (_, i) => (
        <View key={i} style={styles.companion}>
          <Icon name="user" size={14} color={person.color ? colors.ink : colors.onPrimary} />
        </View>
      ))}
    </View>
  );
}

/** Who still has no ride and who comes alone, then what I can do about mine. */
function Footer({
  data,
  rides,
  view,
  me,
  act,
  onOffer,
}: {
  data: TripData;
  rides: RidesView;
  view: TripView;
  me: string;
  act: (action: Action) => void;
  onOffer: () => void;
}) {
  const { cars, own, state, noRide, companions } = rides;
  return (
    <>
      {noRide.length > 0 && (
        <Names
          line={he.rides.noRide}
          ids={noRide}
          view={view}
          companions={companions}
          testID="rides-no-ride"
        />
      )}
      {own.length > 0 && (
        <Names
          line={he.rides.ownWay}
          ids={[...own].sort((a, b) => Number(b === me) - Number(a === me))}
          view={view}
          companions={companions}
        />
      )}
      {state !== 'driving' && (
        <View style={styles.buttons}>
          <PillButton
            label={he.rides.offer}
            variant="soft"
            icon={<Icon name="car" size={18} color={colors.primaryStrong} />}
            onPress={onOffer}
            style={styles.button}
            {...testId('rides-offer')}
          />
          {state === 'none' && (
            <PillButton
              label={he.rides.onOwn}
              variant="quiet"
              onPress={() => act({ type: 'setRide', ride: { kind: 'own' } })}
              style={styles.button}
              {...testId('rides-own')}
            />
          )}
          {state === 'own' && (
            <PillButton
              label={he.rides.wantRide}
              variant="quiet"
              onPress={() => act({ type: 'dropRide', kind: 'own' })}
              style={styles.button}
              {...testId('rides-want')}
            />
          )}
        </View>
      )}
      {state === 'driving' && cars.length > 1 && (
        <Text style={styles.status}>{he.rides.deleteFirst}</Text>
      )}
      <PillButton
        label={he.rides.share}
        accessibilityLabel={he.rides.shareLabel}
        variant="quiet"
        size="sm"
        icon={<Icon name="share" size={16} color={colors.ink} />}
        style={styles.share}
        onPress={() =>
          shareToWhatsApp(
            ridesShareText(data.trip.name, rides, view, tripInviteUrl(data.inviteToken)),
          )
        }
        {...testId('rides-share')}
      />
    </>
  );
}

/** `ברכב: אני, נועה +2 ו־Maya`: every name, "אני" for mine. */
function Names({
  line,
  ids,
  view,
  companions,
  testID,
}: {
  line: (names: string) => string;
  ids: string[];
  view: TripView;
  companions: RidesView['companions'];
  testID?: string;
}) {
  const write = (name: typeof named) =>
    line(joinNames(ids.map((id) => name(view.nameOf(id), companions?.[id]))));
  // A screen reader gets "ועוד 2", not "+2".
  const aloud = ids.some((id) => companions?.[id]) ? write(namedAloud) : undefined;
  return (
    <Text style={styles.status} accessibilityLabel={aloud} {...testId(testID)}>
      {write(named)}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: { padding: space[4] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: space.touch },
  pressed: { opacity: 0.75 },
  texts: { flex: 1, minWidth: 0 },
  title: { ...type.itemTitle, color: colors.ink },
  status: { ...type.caption, color: colors.inkMuted },
  // Looks like a small soft PillButton; the row around it is what's pressed.
  choose: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    justifyContent: 'center',
  },
  chooseText: { ...type.buttonSm, color: colors.primaryStrong },
  chevron: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  tile: {
    padding: space[3],
    gap: space[2],
    borderRadius: radius.input,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.ground,
  },
  myTile: { backgroundColor: colors.primaryTint, borderColor: colors.primary },
  driver: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  details: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[3] },
  detail: { flexDirection: 'row', alignItems: 'center', gap: space[1], flexShrink: 1 },
  shrink: { flexShrink: 1 },
  // A place typed in English still lines up on the start (right) side, by its pin.
  rtl: { writingDirection: 'rtl' },
  // A driver's English name. Not aligned right: the browser would push its "…" out of the box.
  ltr: { writingDirection: 'ltr' },
  name: { flexDirection: 'row', alignItems: 'flex-start', gap: space[1] },
  seats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  circles: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 120,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[1],
  },
  freeSeat: {
    width: avatarSize.xs,
    height: avatarSize.xs,
    borderRadius: avatarSize.xs / 2,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.inkMuted,
  },
  capsule: { flexDirection: 'row', gap: space[1], borderRadius: radius.pill },
  companion: {
    width: avatarSize.xs,
    height: avatarSize.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: { marginStart: 'auto' },
  noRoom: { minHeight: space.touch, justifyContent: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  button: { flexGrow: 1 },
  share: { alignSelf: 'flex-start' },
  fuel: { alignSelf: 'flex-start' },
});
