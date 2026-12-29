import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { he } from '@/i18n/he';
import { ltr, startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

import type { NextStep } from './nextStep';

/** The trip, with the sheet over it where the step has one: closing the sheet leads to the trip. */
function open(kind: NextStep['kind'], tripId: string) {
  const params = { tripId };
  router.push({ pathname: '/trips/[tripId]', params });
  if (kind === 'invite') router.push({ pathname: '/trips/[tripId]/invite', params });
  if (kind === 'place' || kind === 'hour') {
    router.push({ pathname: '/trips/[tripId]/meetup', params });
  }
}

/** The bottom of the next trip's card: the one thing to do about it, and a way there. */
export function NextStepRow({ tripId, step }: { tripId: string; step: NextStep }) {
  // A double tap opens it once: a second trip and sheet would wait under the first. The row works
  // again when the home screen is back.
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      opened.current = false;
    }, []),
  );
  const press = () => {
    if (opened.current) return;
    opened.current = true;
    open(step.kind, tripId);
  };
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
    paddingHorizontal: space[5],
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  pressed: { opacity: 0.75 },
  leaving: { backgroundColor: colors.illustration.sky },
  texts: { flex: 1, minWidth: 0 },
  title: { ...type.itemTitle, color: colors.primaryStrong },
  leavingTitle: { ...type.itemTitle, color: colors.ink },
  // As wide as its text, so an English place also sits at the row's start.
  place: { ...type.caption, color: colors.ink, alignSelf: 'flex-start', maxWidth: '100%' },
  ltr: { writingDirection: 'ltr' },
});
