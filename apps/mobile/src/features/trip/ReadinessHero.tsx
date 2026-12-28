import {
  Pressable,
  type PressableStateCallbackType,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { andMore, fitNames, he, missingCount, missingNames, openTransfers } from '@/i18n/he';
import { rtl } from '@/lib/bidi';
import { countdown } from '@/lib/dates';
import { missingMessage } from '@/lib/share';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { TripData } from '@/state/types';
import { colors, radius, size, space, type } from '@/theme';

import type { TripView } from './derive';

type WebState = PressableStateCallbackType & { focused?: boolean };
type List = 'bring' | 'buy';

/**
 * The top of a trip: one line with what's missing and what's mine, each opening its list, then the
 * first missing names (or an invite, while you're alone). The share button sends what's missing to
 * WhatsApp. Who's in is beside the trip's name, and the countdown on its cover.
 */
export function ReadinessHero({
  data,
  view,
  me,
  now,
  onMissing,
  onMine,
  onInvite,
}: {
  data: TripData;
  view: TripView;
  me: string;
  now: string;
  /** Opens what's missing on that list. */
  onMissing: (list: List) => void;
  onMine: () => void;
  onInvite: () => void;
}) {
  const narrow = useWindowDimensions().width < 360;
  const { trip } = data;
  const { shared, missing, mine } = view.glance;

  if (countdown(trip.startsOn, trip.endsOn, now).phase === 'after') {
    const mineOpen = view.transfers.filter((t) => t.from === me || t.to === me).length;
    return (
      <Card>
        <Text style={styles.state}>
          {mineOpen > 0 ? openTransfers(mineOpen) : he.money.settled}
        </Text>
      </Card>
    );
  }

  // Each in list order.
  const names = {
    bring: missing.filter((i) => i.list === 'bring').map((i) => i.name),
    buy: missing.filter((i) => i.list === 'buy').map((i) => i.name),
  };
  const lists = (['bring', 'buy'] as const).filter((l) => names[l].length > 0);
  const solo = view.active.length === 1;
  const missingText = missingCount(missing.length);
  const mineText = he.status.mineQty(mine.length);

  return (
    <Card gap={space[3]}>
      <View style={styles.top}>
        <View style={styles.line}>
          {missing.length > 0 ? (
            <Half
              label={missingText}
              hint={he.hero.openMissing(missingText)}
              color={colors.ink}
              testID="trip-hero-missing"
              // The list that misses more; the other one has its own row below.
              onPress={() => onMissing(names.bring.length >= names.buy.length ? 'bring' : 'buy')}
            />
          ) : (
            <Text style={[styles.state, shared.length > 0 && styles.covered]}>
              {view.items.length === 0
                ? he.home.noItems
                : shared.length === 0
                  ? he.trip.onlyPersonal
                  : he.trip.allCovered}
            </Text>
          )}
          {mine.length > 0 && (
            <Half
              label={mineText}
              hint={he.hero.openMine(mineText)}
              color={colors.brandStrong}
              testID="trip-hero-mine"
              onPress={onMine}
            />
          )}
        </View>
        {/* With nothing shared, the message would say that all is covered. */}
        {shared.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={he.hero.share}
            {...testId('trip-hero-share')}
            onPress={() =>
              shareToWhatsApp(
                missingMessage(
                  trip,
                  [...names.bring, ...names.buy],
                  // The invite sheet's https link, not the app's own scheme (#210).
                  tripInviteUrl(data.inviteToken),
                ),
              )
            }
            style={(state: WebState) => [
              styles.share,
              state.pressed && styles.pressed,
              state.focused && styles.focus,
            ]}
          >
            <Icon name="share" size={20} color={colors.primaryStrong} />
          </Pressable>
        )}
      </View>
      {solo ? (
        <Pressable
          accessibilityRole="button"
          {...testId('trip-hero-invite')}
          onPress={onInvite}
          style={(state: WebState) => [
            styles.tonal,
            styles.invite,
            state.pressed && styles.pressed,
            state.focused && styles.focus,
          ]}
        >
          <Icon name="userPlus" size={18} color={colors.primaryStrong} />
          <Text style={styles.inviteText}>{he.hero.invite}</Text>
        </Pressable>
      ) : (
        lists.length > 0 && (
          <View style={styles.tonal}>
            {lists.map((list, i) => (
              <NamesRow
                key={list}
                list={list}
                names={names[list]}
                alone={lists.length === 1}
                narrow={narrow}
                divided={i > 0}
                onPress={() => onMissing(list)}
              />
            ))}
          </View>
        )
      )}
    </Card>
  );
}

/** Half of the line: a count that opens its list. */
function Half({
  label,
  hint,
  color,
  testID,
  onPress,
}: {
  label: string;
  hint: string;
  color: string;
  testID: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      {...testId(testID)}
      onPress={onPress}
      style={(state: WebState) => [
        styles.half,
        state.pressed && styles.pressed,
        state.focused && styles.focus,
      ]}
    >
      <Text style={[styles.count, { color }]}>{label}</Text>
      <Icon name="chevronEnd" size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

/** The first missing names of one list. `alone`: the other list misses nothing, so no label. */
function NamesRow({
  list,
  names,
  alone,
  narrow,
  divided,
  onPress,
}: {
  list: List;
  names: string[];
  alone: boolean;
  narrow: boolean;
  divided: boolean;
  onPress: () => void;
}) {
  const shown = fitNames(names, alone ? (narrow ? 30 : 45) : narrow ? 12 : 24);
  const more = names.length - shown.length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={he.hero.missingIn[list](missingNames(shown, names.length))}
      {...testId(`trip-hero-missing-${list}`)}
      onPress={onPress}
      style={(state: WebState) => [
        styles.names,
        divided && styles.divided,
        state.pressed && styles.pressed,
        state.focused && styles.focus,
      ]}
    >
      {alone ? (
        <Text style={[styles.nameText, styles.grow]}>{missingNames(shown, names.length)}</Text>
      ) : (
        <>
          <Text style={styles.listLabel}>{he.hero.list[list]}</Text>
          <View style={styles.namesLine}>
            <Text style={[styles.nameText, styles.shrink]} numberOfLines={1}>
              {/* One name keeps its own direction, so an English one is cut at its end. */}
              {shown.length === 1 ? rtl(shown[0]!) : missingNames(shown, shown.length)}
            </Text>
            {/* Apart from the names, so a long one is cut and the count never is. */}
            {more > 0 && <Text style={[styles.nameText, styles.whole]}>{andMore(more)}</Text>}
          </View>
        </>
      )}
      <Icon name="chevronEnd" size={16} color={colors.primaryStrong} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  // Long counts wrap to a second line, each half whole.
  line: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    columnGap: space[4],
    minHeight: space.touch,
  },
  half: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: space.touch,
    borderRadius: radius.input,
  },
  count: type.buttonLg,
  state: { ...type.itemTitle, color: colors.ink },
  covered: type.buttonLg,
  share: {
    width: size.buttonSm,
    height: size.buttonSm,
    borderRadius: size.buttonSm / 2,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tonal: { borderRadius: radius.input, backgroundColor: colors.primaryTint },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    minHeight: size.buttonSm,
    paddingHorizontal: space[4],
  },
  inviteText: { ...type.buttonSm, color: colors.primaryStrong },
  names: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: space.touch,
    paddingVertical: space[1],
    paddingHorizontal: space[3],
    borderRadius: radius.input,
  },
  divided: {
    borderTopWidth: 1,
    borderTopColor: colors.card,
    borderTopStartRadius: 0,
    borderTopEndRadius: 0,
  },
  listLabel: {
    ...type.caption,
    fontFamily: type.itemTitle.fontFamily,
    color: colors.primaryStrong,
  },
  namesLine: { flex: 1, minWidth: 0, flexDirection: 'row', gap: space[1] },
  nameText: { ...type.caption, color: colors.ink },
  grow: { flex: 1 },
  shrink: { flexShrink: 1, minWidth: 0 },
  whole: { flexShrink: 0 },
  pressed: { opacity: 0.75 },
  focus: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.primary },
});
