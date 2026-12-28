import { seatsTaken, type Car } from '@yallist/domain';
import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { showToast } from '@/components/Toast';
import { he, joinNames } from '@/i18n/he';
import { isolate, ltr } from '@/lib/bidi';
import { countdown } from '@/lib/dates';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { Action } from '@/state/reducer';
import { awaitAnswer, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { avatarSize, colors, radius, space, type } from '@/theme';

import type { TripView } from './derive';
import {
  deriveRides,
  freeSeats,
  ridesShareText,
  ridesShown,
  ridesStatus,
  type RidesView,
} from './rides';

/**
 * Who goes with whom: one row with where I stand, which opens on the cars, their free seats and
 * who has no ride. After the trip it only tells who went.
 */
export function RidesCard({
  data,
  view,
  me,
  now,
  open,
  onToggle,
}: {
  data: TripData;
  view: TripView;
  me: string;
  now: string;
  open: boolean;
  onToggle: () => void;
}) {
  const act = useTripAction(data.trip.id);
  const narrow = useWindowDimensions().width < 360;
  const ended = countdown(data.trip.startsOn, data.trip.endsOn, now).phase === 'after';
  const rides = deriveRides(data, view, me);
  if (!rides || !ridesShown(rides, view, ended)) return null;

  const { cars, state, free } = rides;
  const status = ridesStatus(rides, view, ended);
  const offer = () =>
    router.push({ pathname: '/trips/[tripId]/car', params: { tripId: data.trip.id } });
  const toggles = cars.length > 0;
  const expanded = toggles && open;

  const texts = (
    <>
      {!narrow && <Icon name="car" color={colors.inkMuted} />}
      <View style={styles.texts}>
        <Text style={styles.title} accessibilityRole="header">
          {he.rides.title}
        </Text>
        <Text style={styles.status} numberOfLines={2} {...testId('rides-status')}>
          {status}
        </Text>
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
            accessibilityLabel={`${he.rides.title} ${status}`}
            aria-expanded={open}
            onPress={onToggle}
            style={({ pressed }) => [styles.header, pressed && styles.pressed]}
            {...testId('rides-toggle')}
          >
            {texts}
            {!open && !ended && state === 'none' && free > 0 ? (
              <View style={styles.choose}>
                <Text style={styles.chooseText}>{he.rides.choose}</Text>
              </View>
            ) : (
              <View style={[styles.chevron, open && styles.chevronOpen]}>
                <Icon name="chevronDown" size={20} color={colors.inkMuted} />
              </View>
            )}
          </Pressable>
        ) : (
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
}: {
  car: Car;
  rides: RidesView;
  view: TripView;
  me: string;
  ended: boolean;
  act: (action: Action) => void;
  onEdit: () => void;
}) {
  const { driverId, seats, riders, place, leavesAt } = car;
  const driver = view.displayNameOf(driverId);
  const drives = driverId === me;
  const label = he.rides.carLabel(
    drives ? undefined : driver,
    rides.companions?.[driverId] ?? 0,
    place,
    leavesAt,
    seatsTaken(car, rides.companions),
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
  } else if (rides.state !== 'driving') {
    const mine = riders.includes(me);
    const full = !mine && freeSeats(car, rides.companions) === 0;
    const moving = rides.state === 'seated';
    const join = () =>
      send({ type: 'setRide', ride: { kind: 'seat', driverId } }, () =>
        showToast(he.rides.toasts.joined(driver), 'success'),
      );
    const leave = () =>
      send({ type: 'dropRide', kind: 'seat' }, () => showToast(he.rides.toasts.left));
    // One button whatever it says, so focus stays on it when the label changes.
    button = (
      <PillButton
        label={
          mine ? he.rides.cancelSeat : full ? he.rides.full : moving ? he.rides.move : he.rides.join
        }
        accessibilityLabel={
          mine
            ? he.rides.cancelSeatLabel(driver)
            : full
              ? he.rides.fullLabel(driver)
              : (moving ? he.rides.moveLabel : he.rides.joinLabel)(driver, rides.need)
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
          <Text style={[styles.title, styles.rtl]} numberOfLines={2}>
            {isolate(view.nameOf(driverId))}
          </Text>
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
          <View
            style={styles.circles}
            importantForAccessibility="no-hide-descendants"
            aria-hidden={true}
          >
            {/* After the trip nobody can take a free seat, so only the taken ones are drawn. */}
            {Array.from({ length: ended ? riders.length : seats }, (_, i) =>
              riders[i] ? (
                <Avatar
                  key={i}
                  person={view.avatarOf(riders[i])}
                  size={avatarSize.xs}
                  ring={false}
                />
              ) : (
                <View key={i} style={styles.freeSeat} />
              ),
            )}
          </View>
          {button}
        </View>
      )}
      {riders.length > 0 && (
        <Text style={styles.status}>{he.rides.riders(names(riders, view))}</Text>
      )}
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
  const { cars, own, state, noRide } = rides;
  return (
    <>
      {noRide.length > 0 && (
        <Text style={styles.status} {...testId('rides-no-ride')}>
          {he.rides.noRide(names(noRide, view))}
        </Text>
      )}
      {own.length > 0 && (
        <Text style={styles.status}>
          {he.rides.ownWay(
            names(
              [...own].sort((a, b) => Number(b === me) - Number(a === me)),
              view,
            ),
          )}
        </Text>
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

/** `אני, נועה וMaya`: every name, "אני" for mine. */
function names(ids: string[], view: TripView): string {
  return joinNames(ids.map((id) => isolate(view.nameOf(id))));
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
  // Names and places typed in English still line up on the start (right) side, by the avatar.
  rtl: { writingDirection: 'rtl' },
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
  action: { marginStart: 'auto' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  button: { flexGrow: 1 },
  share: { alignSelf: 'flex-start' },
});
