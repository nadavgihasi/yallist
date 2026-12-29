import { seatsNeeded, type ListKind } from '@yallist/domain';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { PersonChip } from '@/components/Chips';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { dropUndo } from '@/features/trip/useClaim';
import { deriveTrip, type TripView } from '@/features/trip/derive';
import { PersonPicker } from '@/features/trip/PersonPicker';
import { FadeIn } from '@/features/trip/PlanRows';
import { partsText } from '@/features/trip/partsText';
import { namedAloud } from '@/features/trip/rides';
import {
  bringBack,
  canSplit,
  draftRows,
  everyonesPart,
  heldBesides,
  leaveOut,
  move,
  setOff,
  shortOf,
  splitDraft,
  startEdits,
  toLines,
  type Draft,
  type Edits,
  type Row,
} from '@/features/trip/split';
import { he } from '@/i18n/he';
import { focusOn } from '@/lib/aloud';
import { ltr, startsLtr } from '@/lib/bidi';
import { countdown } from '@/lib/dates';
import { buyItems, splitItems, splitMissingLine } from '@/lib/share';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { useToday } from '@/lib/useToday';
import { useOnline, useSplitClaims } from '@/state/split';
import { useMe } from '@/state/store';
import { useTripPending, useTripQuery } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, space, type } from '@/theme';

/** "Who brings and who buys?": a draft of who takes what's missing, to edit and then hand out. */
export default function Split() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const query = useTripQuery(tripId);
  if (!query.data) return null;
  return (
    <SplitBody data={query.data} fetching={query.isFetching} updatedAt={query.dataUpdatedAt} />
  );
}

function SplitBody({
  data,
  fetching,
  updatedAt,
}: {
  data: TripData;
  fetching: boolean;
  updatedAt: number;
}) {
  const me = useMe().userId;
  const tripId = data.trip.id;
  const close = useCloseSheet(tripId);
  const view = deriveTrip(data, me);
  const online = useOnline();
  const pending = useTripPending(tripId);
  const apply = useSplitClaims(tripId);
  const day = useToday();
  const ended = countdown(data.trip.startsOn, data.trip.endsOn, day).phase === 'after';
  const [state, setState] = useState<{ draft: Draft; edits: Edits }>();
  // Made once, from a trip with nothing on its way, and not reshuffled after.
  const ready = !state && !fetching && !pending;
  const fresh = ready ? splitDraft(data) : undefined;
  const nothingToSplit = !!fresh && (!canSplit(data, ended) || fresh.lines.length === 0);
  if (fresh && !nothingToSplit) setState({ draft: fresh, edits: startEdits(fresh) });
  useEffect(() => {
    if (nothingToSplit) close();
  }, [nothingToSplit, close]);

  const sending = useRef(false);
  /** When the trip had been fetched, at the time the draft was sent. */
  const [sentAt, setSentAt] = useState(0);
  const titleRef = useRef<ComponentRef<typeof Text>>(null);
  const result = apply.data;
  useEffect(() => {
    if (result) focusOn(titleRef.current);
  }, [result]);

  if (!state) {
    return (
      <Sheet title={he.split.title} onClose={close}>
        {!online && <Text style={styles.note}>{he.split.offline}</Text>}
      </Sheet>
    );
  }
  const { draft, edits } = state;

  if (result) {
    const nothing = result.given.length === 0;
    // Until the trip is fetched again, neither the list nor the message can say what it has now.
    const updated = updatedAt > sentAt;
    const cut = shortOf(apply.variables ?? [], result.given);
    const send = () => void shareToWhatsApp(partsText(data, view, everyonesPart(data), day));
    const newDraft = () => {
      setState(undefined);
      apply.reset();
    };
    return (
      <Sheet
        title={nothing ? he.split.nothing : he.split.done}
        titleRef={titleRef}
        subtitle={nothing ? undefined : updated ? he.split.now : he.split.updating}
        gap={space[4]}
        onClose={close}
        footer={
          <>
            {nothing ? (
              <PillButton
                label={he.split.newDraft}
                size="lg"
                wide
                onPress={newDraft}
                {...testId('split-new')}
              />
            ) : (
              <PillButton
                label={he.split.send}
                size="lg"
                wide
                disabled={!updated}
                onPress={send}
                {...testId('split-send')}
              />
            )}
            <PillButton
              label={he.close}
              variant="quiet"
              wide
              onPress={() => close()}
              {...testId('split-close')}
            />
          </>
        }
      >
        {(nothing || cut + result.skipped.length > 0) && (
          <Text style={styles.result} {...testId('split-result')}>
            {nothing
              ? he.split.changed
              : cut > 0
                ? he.split.partly(cut + result.skipped.length)
                : he.split.skipped(result.skipped.length)}
          </Text>
        )}
        {!nothing && updated && <WhoBrings data={data} view={view} me={me} />}
      </Sheet>
    );
  }

  const { rows, capped } = draftRows(draft, edits);
  const lines = toLines(draft, rows);
  const count = new Set(lines.map((l) => l.itemId)).size;
  const applying = apply.isPending;
  const has = (list: ListKind) => draft.items.some((i) => i.list === list);
  const title = !has('buy')
    ? he.split.title
    : has('bring')
      ? he.split.titleBoth
      : he.split.titleBuy;
  const send = () => {
    // A second tap can come before the button shows it's disabled.
    if (sending.current) return;
    sending.current = true;
    setSentAt(updatedAt);
    dropUndo();
    apply.mutate(lines, { onSettled: () => (sending.current = false) });
  };

  return (
    <Sheet
      title={title}
      subtitle={he.split.subtitle}
      onClose={close}
      gap={space[4]}
      footer={
        <>
          {capped && <Text style={styles.note}>{he.split.capped(rows.length)}</Text>}
          {!online ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {he.split.offline}
            </Text>
          ) : count === 0 ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {he.split.emptied}
            </Text>
          ) : (
            apply.isError && (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {he.split.failed}
              </Text>
            )
          )}
          <PillButton
            label={
              applying
                ? he.split.applying
                : apply.isError && count > 0
                  ? he.split.retry
                  : he.split.assign(count)
            }
            size="lg"
            wide
            disabled={applying || pending || !online || count === 0}
            onPress={send}
            {...testId('split-apply')}
          />
        </>
      }
    >
      <DraftList
        view={view}
        me={me}
        draft={draft}
        edits={edits}
        rows={rows}
        disabled={applying}
        onChange={(next) => setState({ draft, edits: next })}
      />
    </Sheet>
  );
}

/** Who brings and buys what as the trip has it now, me first, and what's still missing. */
function WhoBrings({ data, view, me }: { data: TripData; view: TripView; me: string }) {
  const { people, missing } = everyonesPart(data);
  const order = [...people].sort((a, b) => Number(b.userId === me) - Number(a.userId === me));
  return (
    <FadeIn>
      <View style={styles.brings} {...testId('split-brings')}>
        {order.map(({ userId, bring, buy }) => (
          <View key={userId} style={styles.bringer}>
            <Avatar person={view.avatarOf(userId)} ring={false} />
            <View style={styles.grow}>
              <PersonName
                name={view.nameOf(userId)}
                extra={seatsNeeded(data.rides?.companions, userId) - 1}
              />
              {bring.length > 0 && (
                <Text style={[styles.caption, styles.rtl]}>{splitItems(bring)}</Text>
              )}
              {buy.length > 0 && (
                <Text style={[styles.caption, styles.rtl]}>{he.split.toBuy(buyItems(buy))}</Text>
              )}
            </View>
          </View>
        ))}
        {missing.length > 0 && (
          <Text style={[styles.missing, styles.rtl]}>{splitMissingLine(missing)}</Text>
        )}
      </View>
    </FadeIn>
  );
}

/** The name, whole (who it is matters more than the row's height), and `+2` for who they bring. */
function PersonName({ name, extra }: { name: string; extra: number }) {
  return (
    <View
      style={styles.nameLine}
      {...(extra > 0 && { accessibilityLabel: namedAloud(name, extra) })}
    >
      <Text style={[styles.name, direction(name)]} accessibilityRole="header">
        {name}
      </Text>
      {extra > 0 && <Text style={styles.name}>{ltr(`+${extra}`)}</Text>}
    </View>
  );
}

/** An English name keeps its own direction, so a cut one ends in "…", and stays at the right. */
const direction = (name: string) => (startsLtr(name) ? styles.ltr : styles.rtl);

/** The draft by person, and who was left out of it. */
function DraftList({
  view,
  me,
  draft,
  edits,
  rows,
  disabled,
  onChange,
}: {
  view: TripView;
  me: string;
  draft: Draft;
  edits: Edits;
  rows: Row[];
  disabled: boolean;
  onChange: (edits: Edits) => void;
}) {
  // Me first, then by joining order.
  const order = [...draft.people].sort((a, b) => Number(b.userId === me) - Number(a.userId === me));
  const taking = order.filter((p) => !edits.out.includes(p.userId));
  const ids = taking.map((p) => p.userId);
  /** The line whose picker is open. */
  const [picking, setPicking] = useState<string>();
  const [said, setSaid] = useState('');
  const say = (text: string) => {
    setSaid(text);
    // The live region below covers the web and Android.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  };
  // Where focus goes once what was tapped has moved or gone.
  const nodes = useRef(new Map<string, ComponentRef<typeof View> | null>());
  const wanted = useRef<string>(undefined);
  useEffect(() => {
    if (!wanted.current) return;
    focusOn(nodes.current.get(wanted.current));
    wanted.current = undefined;
  });
  const node = (key: string) => (n: ComponentRef<typeof View> | null) => {
    nodes.current.set(key, n);
  };
  const change = (next: Edits, focus: string) => {
    wanted.current = focus;
    setPicking(undefined);
    onChange(next);
  };
  const lineKey = (itemId: string, userId: string) => `line:${itemId}:${userId}`;

  const pick = (row: Row, to: string) => {
    if (to !== row.userId) {
      say(
        to === me ? he.split.movedToMe(row.name) : he.split.moved(row.name, view.displayNameOf(to)),
      );
    }
    change(move(edits, row.itemId, row.userId, to), lineKey(row.itemId, to));
  };
  const leave = (userId: string) => {
    say(he.split.spread(view.displayNameOf(userId)));
    change(leaveOut(draft, edits, userId), `out:${userId}`);
  };
  const comeBack = (userId: string) => {
    const next = bringBack(edits, userId);
    const first = draftRows(draft, next).rows.find((r) => r.userId === userId && !r.off);
    change(next, first ? lineKey(first.itemId, userId) : '');
  };

  /** One line of someone's: what they bring or buy, whose picker opens in place. */
  const line = (row: Row) => {
    const { userId } = row;
    const buys = row.list === 'buy';
    const key = lineKey(row.itemId, userId);
    const quantity =
      row.kind !== 'qty'
        ? row.amount
        : row.add < row.needed
          ? he.split.timesOf(row.add, row.needed)
          : he.split.times(row.add);
    if (row.off) {
      return (
        <View key={row.itemId} style={styles.line}>
          <Text style={[styles.item, styles.muted, direction(row.name)]} numberOfLines={2}>
            {row.name}
          </Text>
          <Text style={styles.caption}>{he.split.unassigned}</Text>
          <PillButton
            ref={node(`back:${row.itemId}:${userId}`)}
            label={he.split.putBack}
            accessibilityLabel={he.split.putBackLabel(row.name)}
            variant="soft"
            size="sm"
            disabled={disabled}
            onPress={() => change(setOff(edits, row.itemId, userId, false), key)}
            {...testId(`split-back-${row.itemId}`)}
          />
        </View>
      );
    }
    const open = picking === key && !disabled;
    return (
      <View key={row.itemId}>
        <View style={styles.line}>
          <Pressable
            ref={node(key)}
            accessibilityRole="button"
            accessibilityLabel={
              buys
                ? he.split.lineLabelBuy(row.name, row.amount ?? row.add, view.displayNameOf(userId))
                : he.split.lineLabel(row.name, row.add, view.displayNameOf(userId))
            }
            accessibilityState={{ expanded: open, disabled }}
            aria-expanded={open}
            disabled={disabled}
            onPress={() => setPicking(open ? undefined : key)}
            style={({ pressed }) => [styles.tap, pressed && styles.pressed]}
            {...testId(`split-line-${row.itemId}-${userId}`)}
          >
            <Text
              style={[styles.item, direction(row.name), open && styles.picking]}
              numberOfLines={2}
            >
              {row.name}
            </Text>
            {quantity !== undefined && <Text style={styles.caption}>{quantity}</Text>}
            <View style={open && styles.turned}>
              <Icon name="chevronDown" size={18} color={colors.inkMuted} />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={he.split.takeOutLabel(row.name)}
            disabled={disabled}
            onPress={() =>
              change(setOff(edits, row.itemId, userId, true), `back:${row.itemId}:${userId}`)
            }
            style={({ pressed }) => [styles.x, pressed && styles.pressed]}
            {...testId(`split-out-${row.itemId}-${userId}`)}
          >
            <Icon name="close" size={18} color={colors.inkMuted} />
          </Pressable>
        </View>
        {open && (
          <FadeIn>
            <PersonPicker
              view={view}
              ids={ids}
              value={userId}
              onChange={(to) => pick(row, to)}
              label={buys ? he.split.whoBuys : he.split.who}
              testID="split-who"
            />
          </FadeIn>
        )}
      </View>
    );
  };

  return (
    <>
      <Text style={styles.said} accessibilityLiveRegion="polite">
        {said}
      </Text>
      {taking.map(({ userId, party }) => {
        const theirs = rows.filter((r) => r.userId === userId);
        if (theirs.length === 0) return null;
        const toBuy = theirs.filter((r) => r.list === 'buy');
        const given = theirs.filter((r) => !r.off).length;
        const had = heldBesides(draft, userId, rows);
        const name = view.nameOf(userId);
        return (
          <View key={userId} {...testId(`split-person-${userId}`)}>
            <View style={styles.person}>
              <Avatar person={view.avatarOf(userId)} ring={false} />
              <View style={styles.grow}>
                <PersonName name={name} extra={party - 1} />
                <Text style={styles.caption}>
                  {[he.split.items(given), ...(had ? [he.split.already(had)] : [])].join(' · ')}
                </Text>
              </View>
              {taking.length > 1 && (
                <PillButton
                  label={he.split.notThisTime}
                  accessibilityLabel={he.split.notThisTimeLabel(view.displayNameOf(userId))}
                  variant="quiet"
                  size="sm"
                  style={styles.leave}
                  disabled={disabled}
                  onPress={() => leave(userId)}
                  {...testId(`split-leave-${userId}`)}
                />
              )}
            </View>
            {theirs.filter((r) => r.list === 'bring').map(line)}
            {toBuy.length > 0 && (
              <>
                <View style={styles.buy} {...testId(`split-buy-${userId}`)}>
                  <Icon name="cart" size={18} color={colors.inkMuted} />
                  <Text style={styles.buyText} accessibilityRole="header">
                    {he.split.buyHeader}
                  </Text>
                </View>
                {toBuy.map(line)}
              </>
            )}
          </View>
        );
      })}
      {edits.out.length > 0 && (
        <View style={styles.out}>
          <Text style={styles.caption} accessibilityRole="header">
            {he.split.leftOut}
          </Text>
          <View style={styles.chips}>
            {edits.out.map((id) => (
              <View key={id} style={styles.chip}>
                <PersonChip
                  person={view.avatarOf(id)}
                  name={view.nameOf(id)}
                  label={he.split.bringBackLabel(view.displayNameOf(id))}
                  selected={false}
                  onPress={() => !disabled && comeBack(id)}
                  testID={`split-back-person-${id}`}
                />
              </View>
            ))}
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // Read, not seen.
  said: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  note: { ...type.caption, color: colors.inkMuted, textAlign: 'center' },
  error: { ...type.caption, color: colors.brandStrong, textAlign: 'center' },
  result: { ...type.body, color: colors.ink },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: space.touch,
    marginBottom: space[1],
  },
  // Quieter than what each person brings.
  leave: { backgroundColor: 'transparent' },
  brings: { gap: space[4] },
  bringer: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  missing: { ...type.caption, color: colors.brandStrong },
  grow: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
  name: { ...type.itemTitle, color: colors.ink, flexShrink: 1 },
  caption: { ...type.caption, color: colors.inkMuted },
  buy: { flexDirection: 'row', alignItems: 'center', gap: space[1], marginTop: space[2] },
  buyText: { ...type.label, color: colors.inkMuted },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 48 },
  tap: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  item: { ...type.body, color: colors.ink, flex: 1 },
  picking: { fontFamily: type.itemTitle.fontFamily },
  turned: { transform: [{ rotate: '180deg' }] },
  muted: { color: colors.inkMuted },
  ltr: { writingDirection: 'ltr', textAlign: 'right' },
  rtl: { writingDirection: 'rtl' },
  x: { width: space.touch, height: space.touch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  out: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  chip: { maxWidth: '100%' },
});
