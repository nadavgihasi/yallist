import { formatShekel } from '@yallist/domain';

import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Row } from '@/components/Rows';
import { he } from '@/i18n/he';
import { open } from '@/lib/open';
import { testId } from '@/lib/testId';
import type { TripData } from '@/state/types';
import { colors } from '@/theme';

import type { TripView } from './derive';
import type { MoneyPart } from './parts';

/** Where I stand with the trip's money, and the way to add an expense from the trip itself. */
export function MoneyRow({
  data,
  view,
  onOpenMoney,
}: {
  data: TripData;
  view: TripView;
  onOpenMoney: (part: MoneyPart) => void;
}) {
  const words = he.next.money;
  const mine = data.balances[view.me] ?? 0;
  const spent = view.totalSpent > 0;
  return (
    <Row
      start={<Icon name="coins" color={colors.inkMuted} />}
      title={
        mine > 0
          ? words.owed(formatShekel(mine))
          : mine < 0
            ? words.owe(formatShekel(-mine))
            : spent
              ? words.even
              : words.none
      }
      caption={spent ? words.total(formatShekel(view.totalSpent)) : undefined}
      onPress={() => onOpenMoney(mine === 0 ? 'expenses' : 'settle')}
      id="trip-money"
      end={
        <PillButton
          label={words.add}
          accessibilityLabel={he.trip.fab.money}
          variant="text"
          icon={<Icon name="plus" size={20} strokeWidth={2.5} color={colors.primaryStrong} />}
          style={{ paddingHorizontal: 0 }}
          onPress={() =>
            open({ pathname: '/trips/[tripId]/expenses/new', params: { tripId: data.trip.id } })
          }
          {...testId('trip-add-expense')}
        />
      }
    />
  );
}
