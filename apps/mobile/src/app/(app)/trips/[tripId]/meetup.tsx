import { isMeetupPlace, MEETUP_MAX, type LatLng } from '@yallist/domain';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { TextField } from '@/components/Fields';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { MeetupMap } from '@/features/trip/map/MeetupMap';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { useTrip, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';

/**
 * Sets where the group meets (organizers): a place's name or a map link, and its point on the
 * map. Both empty clears it.
 */
export default function TripMeetup() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const data = useTrip(tripId);
  // The fields copy the trip once, when they mount: opened by URL, wait for it first.
  if (!data) return null;
  return <Form trip={data.trip} />;
}

function Form({ trip }: { trip: TripData['trip'] }) {
  const close = useCloseSheet(trip.id);
  const act = useTripAction(trip.id);
  // As the form first showed it: a refetch replaces `trip`, and Save compares with this.
  const [opened] = useState(trip);
  const [meetup, setMeetup] = useState(opened.meetupText ?? '');
  const [point, setPoint] = useState<LatLng | undefined>(opened.meetupPoint);

  const meetupText = meetup.trim() || null;
  const meetupPoint = point ?? null;
  const bad = meetupText !== null && !isMeetupPlace(meetupText);
  // The name and the point describe one place, so a change to either saves both: one person's
  // name must not end up on another's point.
  const changed =
    meetupText !== (opened.meetupText ?? null) ||
    meetupPoint?.lat !== opened.meetupPoint?.lat ||
    meetupPoint?.lng !== opened.meetupPoint?.lng;
  const save = () => {
    if (bad) return;
    close(() => changed && act({ type: 'setMeetup', meetupText, meetupPoint }));
  };

  return (
    <Sheet
      title={he.links.meetup}
      subtitle={he.links.meetupSubtitle}
      onClose={close}
      footer={
        <PillButton
          label={he.links.save}
          size="lg"
          wide
          disabled={bad}
          {...testId('trip-meetup-save')}
          onPress={save}
        />
      }
    >
      <TextField
        label={he.links.meetupName}
        hint={he.links.meetupHint}
        value={meetup}
        onChangeText={setMeetup}
        placeholder={he.links.meetupPlaceholder}
        maxLength={MEETUP_MAX}
        error={bad ? he.links.badMeetup : undefined}
        {...testId('trip-meetup-name')}
      />
      <MeetupMap
        point={point}
        onPoint={setPoint}
        onName={(name) => !meetup.trim() && setMeetup(name.slice(0, MEETUP_MAX))}
      />
    </Sheet>
  );
}
