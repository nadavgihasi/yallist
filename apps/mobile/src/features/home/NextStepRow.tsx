import { Icon, type IconName } from '@/components/Icon';
import { Row } from '@/components/Rows';
import { he } from '@/i18n/he';
import { isolate, ltr } from '@/lib/bidi';
import { once, open } from '@/lib/open';
import { colors } from '@/theme';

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

const ICON: Record<NextStep['kind'], IconName> = {
  today: 'pin',
  tomorrow: 'pin',
  items: 'plus',
  invite: 'userPlus',
  place: 'pin',
  hour: 'clock',
  choose: 'bag',
};

/** Under the next trip's name: the one thing to do about it, and a way there. */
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
    <Row
      role="link"
      start={<Icon name={ICON[step.kind]} color={colors.inkMuted} />}
      title={leaving && step.hour ? `${title} · ${ltr(step.hour)}` : title}
      caption={leaving ? step.place && isolate(step.place) : undefined}
      link
      onPress={press}
      id="home-next-step"
    />
  );
}
