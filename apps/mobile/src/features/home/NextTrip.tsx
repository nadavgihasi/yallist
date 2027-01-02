import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Row } from '@/components/Rows';
import { deriveTrip } from '@/features/trip/derive';
import { MoneyRow } from '@/features/trip/MoneyRow';
import { NextSteps } from '@/features/trip/NextSteps';
import type { MoneyPart } from '@/features/trip/parts';
import { listParams, type ListSegment } from '@/features/trip/place';
import { derivePlan } from '@/features/trip/plan';
import { deriveRides } from '@/features/trip/rides';
import { MeetupRow } from '@/features/trip/TripLinks';
import { fitNames, he, missingCount, missingNames } from '@/i18n/he';
import { open } from '@/lib/open';
import { useMe } from '@/state/store';
import { useTripQuery } from '@/state/trips';
import type { TripSummary } from '@/state/types';
import { colors, space } from '@/theme';

import { cardGlance } from './cardGlance';
import { nextStep } from './nextStep';
import { NextStepRow } from './NextStepRow';

const NO_TICKS: ReadonlySet<string> = new Set();

/**
 * What the nearest trip asks of me, to do without opening it: the step that comes first, what's
 * mine, when and where, and the trip's own white card. Until the trip itself is here, or without a
 * connection, the home list's numbers stand in.
 */
export function NextTrip({
  summary,
  now,
  beside = false,
}: {
  summary: TripSummary;
  now: string;
  /** Beside the panel, whose own button is the filled one. */
  beside?: boolean;
}) {
  const tripId = summary.trip.id;
  const me = useMe().userId;
  const { data } = useTripQuery(tripId);
  const step = nextStep(summary, now, me);
  const openTrip = (params: object = {}) =>
    open({ pathname: '/trips/[tripId]', params: { tripId, ...params } });
  const openList = (segment: ListSegment) => openTrip(listParams(segment));
  const glance = cardGlance(summary);
  // Choosing what to bring is what the white card is for.
  const stepRow = step && step.kind !== 'choose' && <NextStepRow tripId={tripId} step={step} />;

  if (!data) {
    return (
      <View style={styles.rows}>
        {stepRow}
        {glance.shared > 0 && (
          <Row
            start={<Icon name="bag" color={colors.inkMuted} />}
            title={glance.missing === 0 ? he.trip.allCovered : missingCount(glance.missing)}
            caption={
              glance.missing > 0
                ? missingNames(fitNames(glance.missingNames, 30), glance.missing)
                : undefined
            }
            link
            onPress={() => openList('missing')}
          />
        )}
      </View>
    );
  }

  const view = deriveTrip(data, me);
  const rides = deriveRides(data, view, me);
  const plan = derivePlan(data, view, rides, now, {
    hideLists: false,
    welcoming: false,
    ticks: NO_TICKS,
    control: false,
  });
  const mine = view.glance.mine;
  const leaving = step?.kind === 'tomorrow' || step?.kind === 'today';
  return (
    <View style={styles.rows}>
      {stepRow}
      {mine.length > 0 && (
        <Row
          start={<Icon name="bag" color={colors.inkMuted} />}
          title={he.status.mineQty(mine.length)}
          caption={missingNames(
            fitNames(
              mine.map((i) => i.name),
              30,
            ),
            mine.length,
          )}
          link
          onPress={() => openList('mine')}
          id="home-mine"
        />
      )}
      {/* The step says it on the day and the evening before. */}
      {!leaving && plan?.place === 'set' && (
        <MeetupRow
          bare
          showHour
          trip={data.trip}
          organizer={plan.organizer}
          onOpen={() => openTrip()}
        />
      )}
      <NextSteps
        data={data}
        view={view}
        ride={plan?.ride?.choose ? plan.ride : undefined}
        onRide={() => openTrip()}
        missing={view.glance.missing.length > 0}
        share={false}
        quiet={beside}
        onMissing={() => openList('missing')}
      />
      {view.totalSpent > 0 && (
        <MoneyRow
          data={data}
          view={view}
          onOpenMoney={(part: MoneyPart) => openTrip({ tab: 'money', part })}
        />
      )}
    </View>
  );
}

// 20 from the screen's side; the white card reaches out of it.
const styles = StyleSheet.create({ rows: { paddingHorizontal: space.screen } });
