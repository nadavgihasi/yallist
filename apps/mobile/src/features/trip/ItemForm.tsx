import {
  activeMemberIds,
  claimedQuantity,
  heldCatalogNames,
  neededFor,
  PER_PEOPLE_MAX,
  peopleComing,
  type CatalogItem,
  type Item,
  type ItemKind,
  type ListKind,
  type Meal,
} from '@yallist/domain';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CatalogPicker } from '@/components/CatalogPicker';
import { ChipGroup, FilterChip } from '@/components/Chips';
import { SegmentedControl, Switch } from '@/components/Controls';
import { Input, fieldStyles } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { he } from '@/i18n/he';
import { formatTiny } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { isPending, type NewItemInput } from '@/state/reducer';
import { useTrip } from '@/state/trips';
import { colors, fonts, type } from '@/theme';

import { AddManyLinks } from './bulk/AddManyLinks';
import {
  COUNTER_FROM,
  duplicateOf,
  fillFromCatalog,
  fixedQuantity,
  ITEM_NAME_MAX,
  NEW,
  toSave,
  typedCatalogItem,
  type Draft,
} from './addItem';
import {
  amountFields,
  buyAmountError,
  buyDisplayQty,
  countedByKind,
  initialBuyAmount,
} from './buyAmount';
import { BuyAmountField } from './BuyAmountField';

const KINDS: ItemKind[] = ['single', 'qty', 'each'];

/**
 * The add-item sheet, also used to edit an item: `item` prefills it. Claiming is only offered
 * for a new item; an existing one is claimed from its sheet. A category can be created on the
 * spot: `onSubmit` then gets its name as `newCategory`.
 */
export function ItemForm({
  tripId,
  item,
  list: initialList = 'bring',
  categoryId: initialCategory,
  kind: initialKind = 'single',
  onSubmit,
  onOpen,
  onClose,
}: {
  tripId: string;
  item?: Item;
  list?: ListKind;
  /** Preselected for a new item, e.g. when added from inside a category. */
  categoryId?: string;
  /** Preselected for a new item, e.g. "each" when added from my own list. */
  kind?: ItemKind;
  /** A promise keeps the sheet saving until it settles; a rejection shows on the name field. */
  onSubmit: (item: NewItemInput, claim: boolean, newCategory?: string) => Promise<void> | void;
  /** Opens an item the list already has, offered when the new one would be a duplicate. */
  onOpen?: (itemId: string) => void;
  onClose: () => void;
}) {
  const data = useTrip(tripId);
  const [list, setList] = useState<ListKind>(item?.list ?? initialList);
  const [name, setName] = useState(item?.name ?? '');
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? initialKind);
  // A rule may need just one, under what a fixed number takes.
  const [qty, setQty] = useState(item?.kind === 'qty' ? Math.max(2, item.quantityNeeded) : 4);
  const [perPeople, setPerPeople] = useState(item?.perPeople);
  /** Whether `qty` is a fixed number to go back to when a rule was only tried. */
  const [chosenQty, setChosenQty] = useState(!item?.perPeople);
  const [category, setCategory] = useState(item ? item.categoryId : initialCategory);
  const [newName, setNewName] = useState('');
  const [claim, setClaim] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // The list, how many or the category set by hand: a catalog name typed in full then doesn't
  // override them.
  const [chosen, setChosen] = useState(false);
  // The meal as the form opened, to send only a change of it.
  const [openedMeal] = useState(
    () => data?.meals?.find((m) => m.takesItems && m.id === item?.mealId)?.id ?? null,
  );
  const [meal, setMeal] = useState(openedMeal);
  // Added though the list has it: the duplicate warning was answered.
  const [anyway, setAnyway] = useState(false);
  // The buy list counts by amount and unit (`2 ק״ג`) instead of the bring list's kinds.
  const [buyAmount, setBuyAmount] = useState(() => initialBuyAmount(item));
  // Decided when the sheet opens, so the form doesn't change under the hand if someone takes it.
  const [byKind] = useState(
    () => !!item && countedByKind(item, !!data?.claims.some((c) => c.itemId === item.id)),
  );

  if (!data) return null;

  // Everyone coming now: a rule's number changes under the open form as people join.
  const people = peopleComing(activeMemberIds(data.members), data.rides?.companions);
  const draft: Draft = { list, name, kind, qty, perPeople, category, newName };
  // A new item's name typed in full as the catalog has it (or another name for it) fills in its
  // count and category as tapping its suggestion would, shown on the form and under the field.
  const match = !item && !chosen ? typedCatalogItem(draft) : undefined;
  const shown = match ? fillFromCatalog(draft, match, data.categories) : draft;

  const categories = data.categories
    .filter((c) => c.list === list)
    .sort((a, b) => a.position - b.position);
  // A category of the other list (after switching lists) doesn't apply: uncategorized.
  const picked =
    shown.category === NEW || categories.some((c) => c.id === shown.category)
      ? shown.category
      : undefined;
  const trimmed = name.trim();
  // Only suggest what this list doesn't have yet.
  const taken = heldCatalogNames(data.items.filter((i) => i.list === list).map((i) => i.name));
  const byAmount = list === 'buy' && !byKind;
  const displayQty = buyDisplayQty(item, buyAmount);
  const valid =
    !!trimmed &&
    trimmed.length <= ITEM_NAME_MAX &&
    (picked !== NEW || !!shown.newName.trim()) &&
    (!byAmount || displayQty !== undefined);

  const draftSave = toSave(shown, data.categories, people);
  const save = {
    ...draftSave,
    item: {
      ...draftSave.item,
      ...amountFields(item, list, byAmount, displayQty ?? null),
      ...(meal !== openedMeal && { mealId: meal }),
    },
  };
  // A new item gets its meal on the meal's sheet.
  const meals = item ? (data.meals ?? []).filter((m) => m.takesItems) : [];
  // A new item the list already has (by any of its names) warns before it goes in twice. Not while
  // saving: the item shows on the list at once, and would warn about itself.
  const duplicate =
    !item && !anyway && !saving && trimmed ? duplicateOf(data.items, save.item) : undefined;

  // A catalog item fills in the rest: its list, how it's counted and its category.
  const pick = (entry: CatalogItem) => {
    const next = fillFromCatalog(draft, entry, data.categories);
    setName(next.name);
    setList(next.list);
    setKind(next.kind);
    setQty(next.qty);
    setChosenQty(true);
    setPerPeople(next.perPeople);
    setCategory(next.category);
    setNewName(next.newName);
  };
  // A choice by hand keeps what a typed catalog name filled in, then changes it.
  const choose =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      setKind(shown.kind);
      setQty(shown.qty);
      setPerPeople(shown.perPeople);
      setCategory(shown.category);
      setNewName(shown.newName);
      set(value);
      setChosen(true);
    };

  const chooseKind = (next: ItemKind) => {
    choose(setKind)(next);
    // Only a quantity follows the group.
    if (next !== 'qty') setPerPeople(undefined);
  };
  const toggleByPeople = () => {
    choose(setPerPeople)(shown.perPeople ? undefined : 1);
    if (!shown.perPeople) return;
    const taken = item ? claimedQuantity(item.id, data.claims) : 0;
    setQty(fixedQuantity(shown.perPeople, people, taken, chosenQty ? shown.qty : undefined));
    setChosenQty(true);
  };

  const submit = (force = false) => {
    if (!valid || saving || (duplicate && !force)) return;
    if (force) setAnyway(true);
    const result = onSubmit(save.item, claim, save.newCategory);
    if (!result) return;
    setSaving(true);
    setFailed(false);
    // On success the sheet closes; on failure it stays, with the text, to try again.
    result.catch(() => {
      setSaving(false);
      setFailed(true);
    });
  };

  const claimLabel =
    shown.kind === 'each' && list === 'bring'
      ? he.addItem.claimEach
      : list === 'bring'
        ? he.addItem.claimBring
        : he.addItem.claimBuy;

  return (
    <Sheet
      title={item ? he.editItem.title : he.addItem.title}
      onClose={onClose}
      footer={
        <PillButton
          label={item ? he.editItem.save : he.addItem.cta(save.item.name, list)}
          {...testId('item-form-save')}
          size="lg"
          wide
          disabled={!valid || saving || !!duplicate}
          onPress={() => submit()}
        />
      }
    >
      <SegmentedControl
        options={[
          { value: 'bring', label: he.trip.segments.bring },
          { value: 'buy', label: he.trip.segments.buy },
        ]}
        value={list}
        onChange={choose(setList)}
        style={{ backgroundColor: colors.ground }}
      />

      <View style={styles.field}>
        <View style={styles.labelRow}>
          <Text style={fieldStyles.label}>{he.addItem.what}</Text>
          {name.length >= COUNTER_FROM && (
            <Text style={styles.counter} {...testId('item-form-counter')}>
              {he.addItem.count(name.length, ITEM_NAME_MAX)}
            </Text>
          )}
        </View>
        <Input
          value={name}
          onChangeText={(text) => {
            setName(text);
            setFailed(false);
            setAnyway(false);
          }}
          maxLength={ITEM_NAME_MAX}
          onSubmitEditing={() => submit()}
          returnKeyType="done"
          placeholder={he.addItem.placeholder[list]}
          accessibilityLabel={he.addItem.what}
          {...testId('item-form-name')}
          autoFocus={!item}
          style={styles.input}
        />
        {failed && (
          <Text style={fieldStyles.error} accessibilityLiveRegion="polite">
            {he.addItem.failed}
          </Text>
        )}
        {duplicate && (
          <View style={styles.duplicate} {...testId('item-form-duplicate')}>
            <Text style={fieldStyles.error} accessibilityLiveRegion="polite">
              {he.addItem.duplicate(duplicate.name, duplicate.list)}
            </Text>
            <View style={styles.duplicateActions}>
              {/* One not sent yet can't be changed. */}
              {onOpen && !isPending(duplicate.id) && (
                <PillButton
                  label={he.addItem.openExisting}
                  size="sm"
                  variant="quiet"
                  onPress={() => onOpen(duplicate.id)}
                  {...testId('item-form-open-existing')}
                />
              )}
              <PillButton
                label={he.addItem.addAnyway}
                size="sm"
                variant="quiet"
                onPress={() => submit(true)}
                {...testId('item-form-add-anyway')}
              />
            </View>
          </View>
        )}
        {match && (
          <View style={styles.match} {...testId('item-form-match')}>
            <Icon name="check" size={16} color={colors.primaryStrong} strokeWidth={2.5} />
            <Text style={styles.matchText} numberOfLines={1}>
              {he.addItem.fromCatalog(
                match.name,
                // The category it goes in: a category picked first keeps it.
                picked === NEW
                  ? shown.newName.trim()
                  : (categories.find((c) => c.id === picked)?.name ?? he.trip.uncategorized),
              )}
            </Text>
          </View>
        )}
        {!item && <AddManyLinks tripId={tripId} list={list} text={name} />}
        {!item && <CatalogPicker query={name} list={list} exclude={taken} onPick={pick} />}
      </View>

      {byAmount ? (
        <BuyAmountField
          value={buyAmount}
          error={displayQty === undefined ? buyAmountError(buyAmount) : undefined}
          onChange={setBuyAmount}
          onSubmitEditing={() => submit()}
        />
      ) : (
        <View style={styles.field}>
          <Text style={fieldStyles.label}>{he.addItem.howMany}</Text>
          <View
            style={styles.kinds}
            accessibilityRole="radiogroup"
            accessibilityLabel={he.addItem.howMany}
          >
            {KINDS.map((k) => {
              const selected = k === shown.kind;
              const [label, hint] = he.addItem.kinds[k];
              return (
                <Pressable
                  key={k}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => chooseKind(k)}
                  style={[styles.kind, selected && styles.kindOn]}
                >
                  <Text style={styles.kindLabel}>{label}</Text>
                  <Text style={styles.kindHint}>{hint}</Text>
                </Pressable>
              );
            })}
          </View>
          {shown.kind === 'qty' && (
            <QuantityBox
              qty={shown.qty}
              perPeople={shown.perPeople}
              people={people}
              onQty={choose(setQty)}
              onPerPeople={choose(setPerPeople)}
              onToggle={toggleByPeople}
            />
          )}
        </View>
      )}

      <View style={styles.field}>
        <Text style={fieldStyles.label}>{he.addItem.category}</Text>
        <ChipGroup label={he.addItem.category}>
          {categories.map((c) => (
            <FilterChip
              key={c.id}
              label={c.name}
              selected={c.id === picked}
              onPress={() => choose(setCategory)(c.id)}
            />
          ))}
          <FilterChip
            label={he.trip.uncategorized}
            selected={picked === undefined}
            onPress={() => choose(setCategory)(undefined)}
          />
          <FilterChip
            label={`+ ${he.addItem.newCategory}`}
            selected={picked === NEW}
            onPress={() => choose(setCategory)(NEW)}
          />
        </ChipGroup>
        {picked === NEW && (
          <Input
            value={shown.newName}
            onChangeText={choose(setNewName)}
            placeholder={he.category.placeholder}
            accessibilityLabel={he.category.name}
            maxLength={40}
            // Picked by hand, not filled in by a typed catalog name: typing goes on in the name.
            autoFocus={category === NEW}
            style={styles.input}
          />
        )}
      </View>

      {meals.length > 0 && <MealPicker meals={meals} value={meal} onChange={setMeal} />}

      {!item && (
        // The whole row toggles; the switch stays the one control screen readers and Tab reach
        // (`tabIndex`: on web, `focusable={false}` still leaves the row a tab stop).
        <Pressable
          onPress={() => setClaim(!claim)}
          accessible={false}
          tabIndex={-1}
          style={styles.switchRow}
          {...testId('item-form-claim-row')}
        >
          <Text style={styles.switchLabel}>{claimLabel}</Text>
          <Switch value={claim} onChange={setClaim} label={claimLabel} />
        </Pressable>
      )}
    </Sheet>
  );
}

/**
 * How many of a quantity: a fixed number, or with the switch on, one for every so many people and
 * the number that gives.
 */
function QuantityBox({
  qty,
  perPeople,
  people,
  onQty,
  onPerPeople,
  onToggle,
}: {
  qty: number;
  perPeople: number | undefined;
  people: number;
  onQty: (qty: number) => void;
  onPerPeople: (perPeople: number) => void;
  onToggle: () => void;
}) {
  const need = perPeople ? neededFor(perPeople, people) : 0;
  return (
    <View style={styles.qtyBox}>
      {perPeople ? (
        <NumberRow
          label={he.addItem.perPeople}
          value={perPeople}
          min={1}
          max={PER_PEOPLE_MAX}
          moreLabel={he.addItem.morePerPeople}
          lessLabel={he.addItem.lessPerPeople}
          onChange={onPerPeople}
        />
      ) : (
        <NumberRow
          label={he.addItem.total}
          value={qty}
          min={2}
          moreLabel={he.addItem.more}
          lessLabel={he.addItem.less}
          onChange={onQty}
        />
      )}
      {/* The whole row toggles, as the claim row does. */}
      <Pressable
        onPress={onToggle}
        accessible={false}
        tabIndex={-1}
        style={styles.byPeopleRow}
        {...testId('item-form-by-people-row')}
      >
        <Text style={styles.byPeopleLabel}>{he.addItem.byPeople}</Text>
        <Switch value={!!perPeople} onChange={onToggle} label={he.addItem.byPeopleSwitch} />
      </Pressable>
      {/* Always here, and empty while off: a live region that appears with its text isn't read. */}
      <View
        accessible={!!perPeople}
        accessibilityLiveRegion="polite"
        accessibilityLabel={perPeople ? he.addItem.answer(need, perPeople, people) : undefined}
        // Read whole on the web, not only the part that changed.
        {...{ 'aria-atomic': true }}
        style={perPeople ? styles.answer : styles.noAnswer}
        {...testId('item-form-need')}
      >
        {!!perPeople && (
          <>
            <Text style={styles.need}>{he.addItem.need(need)}</Text>
            <Text style={styles.rule}>{he.addItem.ruleAndPeople(perPeople, people)}</Text>
          </>
        )}
      </View>
    </View>
  );
}

/** A labelled number with its − and + buttons. */
function NumberRow({
  label,
  value,
  min,
  max = Infinity,
  moreLabel,
  lessLabel,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max?: number;
  moreLabel: string;
  lessLabel: string;
  onChange: (value: number) => void;
}) {
  return (
    <View style={styles.qtyRow}>
      <Text style={styles.qtyLabel}>{label}</Text>
      <View style={styles.qtyControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={moreLabel}
          disabled={value >= max}
          onPress={() => onChange(value + 1)}
          style={[styles.qtyButton, value >= max && styles.qtyOff]}
        >
          <Icon name="plus" size={20} />
        </Pressable>
        <Text style={styles.qtyValue}>{value}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={lessLabel}
          disabled={value <= min}
          onPress={() => onChange(value - 1)}
          style={[styles.qtyButton, value <= min && styles.qtyOff]}
        >
          <Icon name="minus" size={20} />
        </Pressable>
      </View>
    </View>
  );
}

/** One row of meals to scroll through, which opens on the item's. */
function MealPicker({
  meals,
  value,
  onChange,
}: {
  meals: Meal[];
  value: string | null;
  onChange: (mealId: string | null) => void;
}) {
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const chip = useRef<ComponentRef<typeof View>>(null);
  const [first] = useState(value);
  // On the web only the row scrolls: `scrollIntoView` would move the sheet too.
  useEffect(() => {
    if (Platform.OS !== 'web' || !chip.current) return;
    const node = chip.current as unknown as HTMLElement;
    const scroller = row.current?.getScrollableNode() as unknown as HTMLElement;
    const at = node.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    scroller.scrollLeft += at.left + at.width / 2 - (view.left + view.width / 2);
  }, []);
  return (
    <View style={styles.field}>
      <Text style={fieldStyles.label}>{he.meals.ingredients.which}</Text>
      <ScrollView
        ref={row}
        horizontal
        style={styles.mealRow}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.meals}
        accessibilityRole="radiogroup"
        accessibilityLabel={he.meals.ingredients.which}
      >
        <FilterChip
          label={he.meals.ingredients.none}
          selected={!meals.some((m) => m.id === value)}
          onPress={() => onChange(null)}
          testID="item-form-meal-none"
        />
        {meals.map((m) => (
          <View
            key={m.id}
            ref={m.id === first ? chip : undefined}
            onLayout={
              m.id === first && Platform.OS !== 'web'
                ? (e) =>
                    row.current?.scrollTo({
                      x: Math.max(0, e.nativeEvent.layout.x - 24),
                      animated: false,
                    })
                : undefined
            }
          >
            <FilterChip
              label={he.meals.ingredients.chip(m.name, formatTiny(m.day))}
              selected={m.id === value}
              onPress={() => onChange(m.id)}
              testID={`item-form-meal-${m.id}`}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 10 },
  // To the sheet's edges, so a meal that doesn't fit peeks in.
  mealRow: { marginHorizontal: -20 },
  meals: { gap: 8, paddingHorizontal: 20 },
  duplicate: { gap: 6 },
  duplicateActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  match: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6 },
  matchText: { flexShrink: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  counter: { fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted, marginStart: 'auto' },
  input: {
    minHeight: 60,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.ground,
    fontFamily: fonts.regular,
    fontSize: 19,
    color: colors.ink,
  },
  kinds: { flexDirection: 'row', gap: 8 },
  kind: {
    flex: 1,
    minHeight: 84,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.ground,
    gap: 4,
  },
  kindOn: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  kindLabel: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  kindHint: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.inkMuted },
  qtyBox: {
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.ground,
  },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  qtyLabel: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  byPeopleRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  byPeopleLabel: { flex: 1, ...type.caption, color: colors.inkMuted },
  answer: { gap: 2, paddingBottom: 4 },
  // Takes back the box's gap.
  noAnswer: { marginTop: -4 },
  need: { ...type.row, color: colors.ink },
  rule: { ...type.caption, color: colors.inkMuted },
  qtyOff: { opacity: 0.35 },
  qtyControls: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  qtyButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyValue: {
    minWidth: 36,
    textAlign: 'center',
    fontFamily: fonts.extraBold,
    fontSize: 24,
    color: colors.ink,
  },
  switchRow: {
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.ground,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  switchLabel: { flex: 1, fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
});
