import type { ListKind } from '@yallist/domain';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Surface } from '@/components/Surface';
import { Tap } from '@/components/Tap';
import { he } from '@/i18n/he';
import { open } from '@/lib/open';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { useTrips } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, radius, space, type } from '@/theme';

import { copySources } from './bulk/copyState';
import type { TripView } from './derive';
import { useListsMessage } from './ShareMissing';
import { canSplit } from './split';

/** What can be done with the whole list, behind its three dots. */
export function ListMenu({
  data,
  view,
  list,
  onClose,
}: {
  data: TripData;
  view: TripView;
  /** Where a new category goes. */
  list: ListKind;
  onClose: () => void;
}) {
  const tripId = data.trip.id;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const message = useListsMessage(data, view);
  const canCopy = copySources(useTrips().data?.trips ?? [], tripId).length > 0;
  const rows: { icon: IconName; label: string; spoken?: string; id: string; act: () => void }[] = [
    ...(canSplit(data, false)
      ? [
          {
            icon: 'userPlus' as const,
            label: he.list.split,
            spoken: he.split.offerLabel,
            id: 'split-open',
            act: () => open({ pathname: '/trips/[tripId]/split', params: { tripId } }),
          },
        ]
      : []),
    ...(view.runEligible.length > 0 && !view.myRun
      ? [
          {
            icon: 'cart' as const,
            label: he.shop.start,
            id: 'list-shop-start',
            act: () => open({ pathname: '/trips/[tripId]/shop/start', params: { tripId } }),
          },
        ]
      : []),
    ...(view.glance.shared.length > 0
      ? [
          {
            icon: 'share' as const,
            label: he.list.share,
            spoken: message.label,
            id: 'list-share',
            act: () => void shareToWhatsApp(message.text),
          },
        ]
      : []),
    {
      icon: 'plus',
      label: he.trip.addCategory,
      id: 'category-new',
      act: () => open({ pathname: '/trips/[tripId]/categories/new', params: { tripId, list } }),
    },
    ...(canCopy
      ? [
          {
            icon: 'calendar' as const,
            label: he.bulk.copy.open,
            id: 'list-copy',
            act: () => open({ pathname: '/trips/[tripId]/items/copy', params: { tripId } }),
          },
        ]
      : []),
  ];
  return (
    <Surface on="white">
      <View style={styles.menu}>
        {rows.map(({ icon, label, spoken, id, act }) => (
          <Tap
            key={id}
            label={spoken}
            testID={id}
            onPress={() => {
              onClose();
              act();
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Icon name={icon} size={22} color={colors.primaryStrong} />
            <Text style={styles.label}>{label}</Text>
          </Tap>
        ))}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  menu: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 48 },
  label: { ...type.row, color: colors.ink, flex: 1 },
  pressed: { opacity: 0.6 },
});
