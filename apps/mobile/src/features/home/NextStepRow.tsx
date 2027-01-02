import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { he } from '@/i18n/he';
import { ltr, startsLtr } from '@/lib/bidi';
import { once, open } from '@/lib/open';
import { testId } from '@/lib/testId';
import { colors, radius, space, type } from '@/theme';

import type { NextStep } from './nextStep';

/** The trip, with the sheet over it where the step has one: closing the sheet leads to the trip. */
function openStep(kind: NextStep['kind'], tripId: string) {
  const params = { tripId };
  open({ pathname: '/trips/[tripId]', params });
  if (kind === 'invite') open({ pathname: '/trips/[tripId]/invite', params });
  if (kind === 'place' || kind === 'hour') {
    open({ pathname: '/trips/[tripId]/meetup', params });
  }
}

/** The bottom of the next trip's card: the one thing to do about it, and a way there. */
export function NextStepRow({ tripId, step }: { tripId: string; step: NextStep }) {
  // The trip and the sheet over it are one press.
  const press = () => once('home-next-step', () => openStep(step.kind, tripId));
  const leaving = step.kind === 'tomorrow' || step.kind === 'today';
  const title =
    step.kind === 'tomorrow'
      ? he.tomorrow.title
      : step.kind === 'today'
        ? he.home.step.today
        : he.home.step[step.kind];
  return (
    <Pressable
      onPress={press}
      style={({ pressed }) => [styles.row, leaving && styles.leaving, pressed && styles.pressed]}
      accessibilityRole="link"
      {...testId('home-next-step')}
    >
      <View style={styles.texts}>
        <Text style={leaving ? styles.leavingTitle : styles.title}>
          {leaving && step.hour ? `${title} · ${ltr(step.hour)}` : title}
        </Text>
        {leaving && !!step.place && (
          <Text style={[styles.place, startsLtr(step.place) && styles.ltr]} numberOfLines={1}>
            {step.place}
          </Text>
        )}
      </View>
      <Icon name="chevronEnd" size={16} color={leaving ? colors.ink : colors.primaryStrong} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: 48,
    paddingVertical: space[3],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  pressed: { opacity: 0.75 },
  leaving: {
    backgroundColor: colors.illustration.sky,
    paddingHorizontal: space[3],
    borderRadius: radius.input,
    borderTopWidth: 0,
  },
  texts: { flex: 1, minWidth: 0 },
  title: { ...type.row, color: colors.primaryStrong },
  leavingTitle: { ...type.row, color: colors.ink },
  // As wide as its text, so an English place also sits at the row's start.
  place: { ...type.caption, color: colors.ink, alignSelf: 'flex-start', maxWidth: '100%' },
  ltr: { writingDirection: 'ltr' },
});
