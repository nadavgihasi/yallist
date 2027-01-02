import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { AVATAR_COLORS, type CoverId, type TemplateId } from '@yallist/domain';

import { AvatarStack, type AvatarPerson } from '@/components/Avatar';
import { FilterChip, PersonChip, SuggestionChip } from '@/components/Chips';
import { SegmentedControl, Segments, Switch } from '@/components/Controls';
import { Countdown } from '@/components/Countdown';
import { Cover } from '@/components/Cover';
import { CoverPicker } from '@/components/CoverPicker';
import { AmountField, TextField } from '@/components/Fields';
import { ActionBar } from '@/components/ActionBar';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Icon } from '@/components/Icon';
import { EmptyState } from '@/components/EmptyState';
import { Group, NextCard, Row } from '@/components/Rows';
import { Logo } from '@/components/Logo';
import { Pill } from '@/components/Pill';
import { PillButton } from '@/components/PillButton';
import { Progress } from '@/components/Progress';
import { Stat } from '@/components/Stat';
import { StatusRing } from '@/components/StatusRing';
import { Surface } from '@/components/Surface';
import { TripTile } from '@/components/TripTile';
import { addDays, today } from '@/lib/dates';
import { colors, space, type } from '@/theme';

const PEOPLE: AvatarPerson[] = ['ד', 'מ', 'ר', 'ש', 'א', 'י'].map((initial, i) => ({
  initial,
  color: AVATAR_COLORS[i],
}));
const NOW = today();
/** Start and end dates that put a trip in each countdown phase. */
const PHASES: [string, string][] = [
  [addDays(NOW, 14), addDays(NOW, 15)],
  [addDays(NOW, 1), addDays(NOW, 2)],
  [NOW, NOW],
  [NOW, addDays(NOW, 1)],
];
const TEMPLATES: TemplateId[] = [
  'camp',
  'grill',
  'zimmer',
  'beach',
  'hike',
  'trek',
  'flight',
  'ski',
  'blank',
];
/** Every text style by name; `tripTitle` and `wideLead` come in sizes. */
const TYPE_STYLES = Object.entries(type).flatMap(([name, style]): [string, TextStyle][] =>
  'fontFamily' in style
    ? [[name, style]]
    : Object.entries(style).map(([key, sized]) => [`${name}.${key}`, sized]),
);

/** Dev-only gallery of the design-system components. */
export default function ComponentsPreview() {
  const [filter, setFilter] = useState('all');
  const [list, setList] = useState<'bring' | 'buy'>('bring');
  const [on, setOn] = useState(true);
  const [amount, setAmount] = useState('120');
  const [cover, setCover] = useState<CoverId>('camp');

  if (!__DEV__) return <Redirect href="/" />;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Logo />
        <Text style={styles.h1}>רכיבים</Text>

        {TYPE_STYLES.map(([name, style]) => (
          <View key={name}>
            <Text style={styles.styleName}>{name}</Text>
            <Text style={[style, styles.sample]}>קמפינג בכנרת 12:30</Text>
          </View>
        ))}

        <ScreenHeader title="התיק שלי" caption="קמפינג בכנרת" backLabel="חזרה" onBack={() => {}} />

        <View style={styles.row}>
          {TEMPLATES.map((s) => (
            <TripTile key={s} template={s} />
          ))}
        </View>
        <Cover scene={cover} style={styles.cover} />
        <CoverPicker value={cover} onChange={setCover} />
        <Cover scene={cover} style={styles.band}>
          <View style={[styles.row, styles.onCover]}>
            {PHASES.map(([startsOn, endsOn]) => (
              <Countdown key={startsOn + endsOn} startsOn={startsOn} endsOn={endsOn} now={NOW} />
            ))}
          </View>
        </Cover>

        <Group gap={space[3]}>
          <View style={styles.row}>
            <Pill label="חסרים 13" />
            <Pill label="אצלך 2" tone="brand" />
            <Pill label="חדש" tone="primary" />
          </View>
          <View style={styles.row}>
            <Stat value="₪180.00" label="הוצאות בטיול" />
            <Stat value="₪60.00" label="את חייבת" />
          </View>
          <AvatarStack people={PEOPLE.slice(0, 3)} label="דנה, מיכל ורון" />
        </Group>

        <Group gap={space[3]}>
          <Progress done={9} total={20} />
          <AvatarStack people={PEOPLE} />
          <View style={styles.row}>
            <StatusRing state="open" />
            <StatusRing state="held" />
            <StatusRing state="done" label="נקנה" />
          </View>
        </Group>

        {(['paper', 'white'] as const).map((ground) => (
          <Surface key={ground} on={ground}>
            <View style={[styles.buttons, ground === 'white' && styles.white]}>
              {[false, true].map((disabled) => (
                <View key={String(disabled)} style={styles.row}>
                  <PillButton
                    label="יש לי"
                    disabled={disabled}
                    icon={<Icon name="check" size={16} color={colors.onPrimary} />}
                  />
                  <PillButton label="אני אביא" variant="pill" disabled={disabled} />
                  <PillButton
                    label="ביטול"
                    variant="text"
                    disabled={disabled}
                    icon={<Icon name="close" size={16} color={colors.primaryStrong} />}
                  />
                  <PillButton label="מחיקת הפריט" variant="danger" disabled={disabled} />
                </View>
              ))}
              <PillButton label="יצירת הטיול" size="lg" wide />
            </View>
          </Surface>
        ))}
        <Segments
          options={[
            { value: 'bring', label: 'להביא' },
            { value: 'buy', label: 'לקנות' },
          ]}
          value={list}
          onChange={setList}
        />

        <View style={styles.row}>
          {[
            ['all', 'הכול', 20],
            ['missing', 'חסר', 11],
            ['mine', 'אצלי', 2],
          ].map(([value, label, count]) => (
            <FilterChip
              key={value}
              label={String(label)}
              count={Number(count)}
              selected={filter === value}
              onPress={() => setFilter(String(value))}
            />
          ))}
        </View>
        <SegmentedControl
          options={[
            { value: 'bring', label: 'ציוד · 20' },
            { value: 'buy', label: 'קניות · 7' },
          ]}
          value={list}
          onChange={setList}
        />
        <Group gap={space[3]}>
          <View style={styles.row}>
            <PersonChip person={PEOPLE[0]!} name="דנה" selected={on} onPress={() => setOn(!on)} />
            <SuggestionChip label="מלקחיים" onPress={() => {}} />
          </View>
          <View style={styles.row}>
            <Text style={styles.body}>אני אביא את זה</Text>
            <Switch value={on} onChange={setOn} label="אני אביא את זה" />
          </View>
          <TextField label="שם הטיול" placeholder="למשל: קמפינג בכנרת" />
          <AmountField label="כמה?" value={amount} onChangeText={setAmount} />
        </Group>

        <Group title="ציוד" count="חסר 1">
          <Row start={<Icon name="bag" color={colors.inkMuted} />} title="מנגל" quantity="2" />
          <Row title="פחמים" caption="אף אחד לא מביא" link onPress={() => {}} />
        </Group>
        <NextCard>
          <Row title="מנגל" end={<PillButton label="אני אביא" variant="pill" />} />
        </NextCard>
        <EmptyState title="אין כאן מה שחסר" text="כל הפריטים ברשימה הזו מכוסים." />
        <View style={styles.spacer} />
      </ScrollView>
      <ActionBar safe label="פריט חדש" onPress={() => {}} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  content: {
    padding: space.screen,
    paddingTop: 48,
    gap: space[4],
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  h1: { ...type.headline, color: colors.ink },
  styleName: { ...type.caption, color: colors.inkMuted },
  sample: { color: colors.ink },
  cover: { height: 160, borderRadius: 24 },
  band: { height: 88, borderRadius: 24 },
  onCover: { padding: space[3] },
  buttons: { gap: space[2] },
  white: { backgroundColor: colors.card, padding: space[3], borderRadius: 24 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], alignItems: 'center' },
  body: { ...type.body, color: colors.ink, flex: 1 },
  spacer: { height: 120 },
});
