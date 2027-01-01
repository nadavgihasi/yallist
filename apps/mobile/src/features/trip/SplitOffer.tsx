import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { PillButton } from '@/components/PillButton';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import type { TripData } from '@/state/types';

import { canSplit } from './split';

/** Opens the draft of who brings and who buys what's missing, from either list, while there's something to split. */
export function SplitOffer({ data, ended }: { data: TripData; ended: boolean }) {
  if (!canSplit(data, ended)) return null;
  return (
    <PillButton
      label={he.split.offer}
      accessibilityLabel={he.split.offerLabel}
      variant="soft"
      size="sm"
      style={styles.end}
      onPress={() =>
        router.push({ pathname: '/trips/[tripId]/split', params: { tripId: data.trip.id } })
      }
      {...testId('split-open')}
    />
  );
}

const styles = StyleSheet.create({ end: { marginStart: 'auto' } });
