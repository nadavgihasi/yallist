import { ALBUM_URL_MAX, parseAlbumUrl } from '@yallist/domain';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { TextField } from '@/components/Fields';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { useTrip, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';

/** Sets the trip's photo album (organizers): a Google Photos link. Empty clears it. */
export default function TripAlbum() {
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
  const [album, setAlbum] = useState(opened.albumUrl ?? '');

  const albumUrl = album.trim() || null;
  const bad = albumUrl !== null && !parseAlbumUrl(albumUrl);
  const changed = albumUrl !== (opened.albumUrl ?? null);
  const save = () => {
    if (bad) return;
    close(() => changed && act({ type: 'setAlbum', albumUrl }));
  };

  return (
    <Sheet
      title={he.links.albumLabel}
      subtitle={he.links.albumSubtitle}
      onClose={close}
      footer={
        <PillButton
          once
          label={he.links.save}
          size="lg"
          wide
          disabled={bad}
          {...testId('trip-album-save')}
          onPress={save}
        />
      }
    >
      <TextField
        label={he.links.albumLink}
        hint={he.links.albumHint}
        value={album}
        onChangeText={setAlbum}
        onSubmitEditing={save}
        returnKeyType="done"
        placeholder="https://photos.app.goo.gl/…"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={ALBUM_URL_MAX}
        error={bad ? he.links.badAlbum : undefined}
        {...testId('trip-album-url')}
      />
    </Sheet>
  );
}
