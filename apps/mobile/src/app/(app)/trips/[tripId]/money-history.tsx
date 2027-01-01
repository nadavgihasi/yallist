import { useLocalSearchParams } from 'expo-router';

import { Sheet } from '@/components/Sheet';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { deriveTrip } from '@/features/trip/derive';
import { MoneyHistory } from '@/features/trip/MoneyHistory';
import { he } from '@/i18n/he';
import { useMe } from '@/state/store';
import { useTrip } from '@/state/trips';
import { space } from '@/theme';

/** Who added, changed or deleted the trip's expenses and payments. */
export default function MoneyHistoryScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const data = useTrip(tripId);
  const me = useMe().userId;
  const close = useCloseSheet(tripId);
  if (!data) return null;
  return (
    <Sheet title={he.history.title} onClose={close} gap={space[5]}>
      <MoneyHistory tripId={tripId} me={me} nameOf={deriveTrip(data, me).displayNameOf} />
    </Sheet>
  );
}
