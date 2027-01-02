import { isDone, listProgress, QUICK_SUGGESTIONS, type Item } from '@yallist/domain';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AvatarStack } from '@/components/Avatar';
import { SuggestionChip } from '@/components/Chips';
import { Segments } from '@/components/Controls';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Tap } from '@/components/Tap';
import { he, missingCount, packedCount } from '@/i18n/he';
import { newId } from '@/lib/newId';
import { open } from '@/lib/open';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { useBag } from '@/state/bag';
import { useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { avatarSize, categoryAccent, colors, space, type } from '@/theme';

import { AgainOffer } from './AgainOffer';
import { BagCards } from './BagCards';
import { CopyFromTripButton } from './bulk/AddManyLinks';
import { toAvatar, type TripView } from './derive';
import { ItemRow } from './ItemRow';
import { ListMenu } from './ListMenu';
import { listView, type ListGroup } from './listView';
import { myItems, myPackedCount, sharedItems } from './parts';
import { LIST_SEGMENTS, listOf, type ListSegment } from './place';
import { ReceiptsCard } from './ReceiptsCard';
import { itemKey } from './reveal';
import { RevealTarget } from './RevealTarget';
import { useListsMessage } from './ShareMissing';
import { ShopBanner } from './ShopBanner';
import { dropUndo, useClaim } from './useClaim';

/**
 * The list: everything missing from both lists, each list by category with what's settled behind a
 * line, and what's mine. One headline and one row of words over it.
 */
export function ListPlace({
  segment,
  onSegment,
  data,
  view,
  me,
  ended,
  shownKeys,
  onToggle,
  columns = false,
}: {
  segment: ListSegment;
  onSegment: (segment: ListSegment) => void;
  data: TripData;
  view: TripView;
  me: string;
  /** The trip is over: who took what, with nothing left to plan or add. */
  ended: boolean;
  /** What is opened: a category's settled things, and the shops' items by expense id. */
  shownKeys: ReadonlySet<string>;
  onToggle: (key: string) => void;
  /** Room for what to bring beside what to buy. */
  columns?: boolean;
}) {
  const tripId = data.trip.id;
  const act = useTripAction(tripId);
  // Only what we bring: there's nothing to buy of what's already at home.
  const bag = useBag().data ?? [];
  const [menu, setMenu] = useState(false);
  const message = useListsMessage(data, view);
  const list = listOf(segment);
  const { groups, receipts, count } = listView(segment, data, view, ended);
  const claim = useClaim(tripId, data, (item, after) =>
    segment === 'mine'
      ? myItems([item], after.claims, me).length > 0
      : !isDone(item, after.claims, after.expenses, view.activeIds),
  );
  const segments = LIST_SEGMENTS.filter((s) => !ended || s !== 'missing').map((value) => ({
    value,
    label:
      value === 'mine' && view.glance.mine.length > 0
        ? he.list.mineCount(view.glance.mine.length)
        : he.trip.segments[value],
  }));
  const bare =
    segment === 'missing'
      ? view.glance.shared.length === 0
      : groups.every((g) => g.rows.length + g.settled.length === 0) && receipts.length === 0;

  const row = (item: Item) => (
    <RevealTarget key={item.id} id={itemKey(item.list, item.name)}>
      <ItemRow
        item={item}
        claims={data.claims}
        view={view}
        me={me}
        bag={item.list === 'bring' && !ended ? bag : undefined}
        ended={ended}
        stepper={segment === 'mine'}
        onOpen={() =>
          open({ pathname: '/trips/[tripId]/items/[itemId]', params: { tripId, itemId: item.id } })
        }
        onOpenExpense={(expenseId) =>
          open({ pathname: '/trips/[tripId]/expenses/[expenseId]', params: { tripId, expenseId } })
        }
        onClaim={(quantity, picked) => claim(item, quantity, picked)}
        onPack={(packed) => {
          dropUndo();
          act({ type: 'setPacked', itemId: item.id, packed });
        }}
      />
    </RevealTarget>
  );

  const editCategory = (categoryId: string) =>
    open({ pathname: '/trips/[tripId]/categories/[categoryId]', params: { tripId, categoryId } });

  const group = (g: ListGroup) => {
    const name = g.list ? he.trip.segments[g.list] : (g.category?.name ?? he.trip.uncategorized);
    const people = view.active.filter((m) =>
      g.settled.some((i) => data.claims.some((c) => c.itemId === i.id && c.userId === m.userId)),
    );
    const shown = shownKeys.has(g.key);
    // A list with no categories needs no heading that says so.
    const alone = !g.list && !g.category && groups.length === 1;
    const allSettled = g.rows.length === 0 && g.settled.length > 0;
    const edits = !ended && g.category;
    // The colour picked for the category.
    const dot = !g.list && (
      <View style={[styles.dot, { backgroundColor: categoryAccent(g.category?.color, g.at) }]} />
    );
    return (
      <View>
        {/* Nothing missing in it: one line says so, with its name. */}
        {!allSettled && !alone && (
          <View style={styles.heading}>
            {dot}
            {edits ? (
              <Tap
                label={he.trip.editCategory(name)}
                onPress={() => editCategory(g.category!.id)}
                style={styles.name}
              >
                <Text style={styles.headingText} accessibilityRole="header">
                  {name}
                </Text>
                <Icon name="pencil" size={14} color={colors.inkFaint} />
              </Tap>
            ) : (
              <Text style={[styles.headingText, styles.grow]} accessibilityRole="header">
                {name}
              </Text>
            )}
            {g.missing > 0 && <Text style={styles.count}>{missingCount(g.missing)}</Text>}
            {edits && <AddTo tripId={tripId} category={g.category!} />}
          </View>
        )}
        {g.rows.map(row)}
        {g.settled.length > 0 && (
          <View style={styles.settledRow}>
            <Tap
              state={{ expanded: shown }}
              onPress={() => onToggle(g.key)}
              style={styles.settled}
              testID={`list-settled-${g.key}`}
            >
              {allSettled && !alone && dot}
              {people.length > 0 && (
                <AvatarStack people={people.map(toAvatar)} size={avatarSize.sm} />
              )}
              <Text style={styles.settledText}>
                {allSettled && !alone ? (
                  <>
                    <Text style={styles.settledName}>{name}</Text> {he.list.allSettled}
                  </>
                ) : (
                  he.list.settled(g.settled.length)
                )}
              </Text>
              <View style={shown && styles.turned}>
                <Icon name="chevronDown" size={20} color={colors.inkMuted} />
              </View>
            </Tap>
            {allSettled && edits && shown && (
              <Tap
                label={he.trip.editCategory(name)}
                onPress={() => editCategory(g.category!.id)}
                style={styles.add}
                testID="list-edit-settled"
              >
                <Icon name="pencil" size={18} color={colors.primaryStrong} />
              </Tap>
            )}
            {allSettled && edits && <AddTo tripId={tripId} category={g.category!} />}
          </View>
        )}
        {shown && g.settled.map(row)}
      </View>
    );
  };

  const side = columns && segment === 'missing' && groups.length === 2;
  const progress =
    segment === 'bring' && !ended
      ? listProgress(
          sharedItems(view.items.filter((i) => i.list === 'bring')),
          data.claims,
          view.activeIds,
        )
      : undefined;
  const mine = segment === 'mine' ? groups.flatMap((g) => g.rows) : [];
  const packed = myPackedCount(mine, data.claims, me);
  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <Text style={styles.headline} accessibilityRole="header" {...testId('list-headline')}>
          {ended
            ? he.list.headline.ended
            : bare
              ? he.list.headline.empty
              : segment === 'mine'
                ? count === 0 && groups.length > 0
                  ? he.trip.segments.mine
                  : he.list.headline.mine(count)
                : he.list.headline[segment](count)}
        </Text>
        {!ended && (
          <Tap
            label={he.list.menu}
            state={{ expanded: menu }}
            onPress={() => setMenu(!menu)}
            style={styles.more}
            testID="list-menu"
          >
            <Icon name="dots" strokeWidth={3} />
          </Tap>
        )}
      </View>
      {menu && <ListMenu data={data} view={view} list={list} onClose={() => setMenu(false)} />}
      <Segments options={segments} value={segment} onChange={onSegment} testID="trip-tab" endLast />
      {/* After the trip, only a run I left open: the row is how to finish or cancel it. */}
      {segment === 'buy' && (!ended || view.myRun) && (
        <View style={styles.banner}>
          <ShopBanner data={data} view={view} me={me} />
        </View>
      )}
      {(segment === 'bring' || segment === 'missing') && data.trip.startedFrom && (
        <AgainOffer data={data} ended={ended} />
      )}
      {segment === 'mine' && <BagCards data={data} view={view} me={me} bag={bag} />}
      {progress && progress.packed > 0 && (
        <Text style={styles.note} {...testId('bring-packed')}>
          {packedCount(progress.packed)}
        </Text>
      )}
      {!ended && packed > 0 && (
        <Text style={styles.note} {...testId('mine-packed')}>
          {he.trip.minePacked(packed, mine.length)}
        </Text>
      )}
      {bare &&
        (ended ? (
          <Text style={styles.note}>{he.recap.noItems}</Text>
        ) : segment === 'mine' ? (
          <EmptyState
            spot={data.trip.cover}
            {...he.trip.empty.mineList}
            actions={
              view.glance.missing.length > 0
                ? [{ label: he.trip.empty.toMissing, onPress: () => onSegment('missing') }]
                : undefined
            }
          />
        ) : (
          // A new blank list: one tap adds a common item.
          <EmptyState {...he.trip.empty.all}>
            <View style={styles.chips}>
              {QUICK_SUGGESTIONS[list].map((name) => (
                <SuggestionChip
                  key={name}
                  label={name}
                  onPress={() =>
                    act({
                      type: 'addItem',
                      id: newId(),
                      item: { list, name, kind: 'single', quantityNeeded: 1, categoryId: null },
                      claim: 0,
                      at: new Date().toISOString(),
                    })
                  }
                />
              ))}
            </View>
            <CopyFromTripButton tripId={tripId} />
          </EmptyState>
        ))}
      {segment === 'missing' && !bare && groups.length === 0 && (
        <View style={styles.covered} {...testId('list-covered')}>
          <Text style={styles.coveredText}>{he.list.covered}</Text>
          <PillButton
            label={he.list.share}
            accessibilityLabel={message.label}
            variant="pill"
            style={styles.share}
            icon={<Icon name="share" size={18} color={colors.primaryStrong} />}
            onPress={() => void shareToWhatsApp(message.text)}
            {...testId('list-covered-share')}
          />
        </View>
      )}
      <View style={[styles.groups, side ? styles.side : columns && styles.one]}>
        {groups.map((g) => (
          <View key={g.key} style={side && styles.half}>
            {group(g)}
          </View>
        ))}
      </View>
      {receipts.length > 0 && (
        <ReceiptsCard
          receipts={receipts}
          data={data}
          view={view}
          me={me}
          ended={ended}
          open={shownKeys}
          onToggle={onToggle}
        />
      )}
    </View>
  );
}

/** Adds an item straight into a category. */
function AddTo({ tripId, category }: { tripId: string; category: TripData['categories'][number] }) {
  return (
    <Tap
      label={he.trip.addToCategoryLabel(category.name)}
      onPress={() =>
        open({
          pathname: '/trips/[tripId]/items/new',
          params: { tripId, list: category.list, categoryId: category.id },
        })
      }
      style={styles.add}
    >
      <Icon name="plus" size={20} color={colors.primaryStrong} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  // The page's own 12, and 8 more: text and rings start 20 from the side.
  wrap: { gap: space[2], paddingHorizontal: space[2] },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  headline: { ...type.headline, color: colors.ink, flex: 1 },
  more: { alignItems: 'center', justifyContent: 'center', marginEnd: -10 },
  note: { ...type.caption, color: colors.inkMuted },
  banner: { gap: space[2], marginTop: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[2] },
  groups: { gap: space[3] },
  side: { flexDirection: 'row', gap: space[6] },
  // Each row's button near its name.
  one: { maxWidth: 480 },
  half: { flex: 1, minWidth: 0 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: space.touch },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  headingText: { ...type.sectionSm, color: colors.ink, flexShrink: 1 },
  grow: { flex: 1 },
  count: { ...type.caption, fontFamily: type.row.fontFamily, color: colors.brandStrong },
  add: { alignItems: 'center', justifyContent: 'center', marginEnd: -12 },
  settledRow: { flexDirection: 'row', alignItems: 'center' },
  settled: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 48 },
  settledText: { ...type.body, color: colors.inkMuted, flex: 1 },
  settledName: { ...type.sectionSm, color: colors.ink },
  turned: { transform: [{ rotate: '180deg' }] },
  covered: { gap: space[4], paddingVertical: space[3] },
  share: { alignSelf: 'flex-start' },
  coveredText: { ...type.body, color: colors.inkMuted },
});
