import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg from 'react-native-svg';

import { crop } from '@/components/coverCrop';
import { FOCUS, WholeCover } from '@/components/coverScenes';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { showToast } from '@/components/Toast';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { deriveTrip } from '@/features/trip/derive';
import { deriveRides } from '@/features/trip/rides';
import { PICTURE_H, PICTURE_W, tripPicture, type TripPicture } from '@/features/trip/tripPicture';
import { he } from '@/i18n/he';
import { countdown, formatRange } from '@/lib/dates';
import { canSharePicture, drawPicture, sharePicture } from '@/lib/sharePicture';
import { testId } from '@/lib/testId';
import { useMe } from '@/state/store';
import { useTrip } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, radius, space, type } from '@/theme';

/** The trip as a picture for a story: made when this opens, seen, then shared in one tap. */
export default function Picture() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const data = useTrip(tripId);
  // A link to it opened on a phone build, which can't make one yet.
  if (!canSharePicture)
    return <Redirect href={{ pathname: '/trips/[tripId]', params: { tripId } }} />;
  return data ? <PictureSheet data={data} /> : null;
}

function PictureSheet({ data }: { data: TripData }) {
  const { trip } = data;
  const close = useCloseSheet(trip.id);
  const me = useMe().userId;
  const { height } = useWindowDimensions();
  const picture = useMemo(() => {
    const view = deriveTrip(data, me);
    return tripPicture({
      cover: trip.cover,
      name: trip.name,
      dates: formatRange(trip.startsOn, trip.endsOn),
      phase: countdown(trip.startsOn, trip.endsOn).phase,
      members: view.active,
      me,
      extra: deriveRides(data, view, me)?.extra ?? 0,
    });
  }, [data, trip, me]);
  const { scene, blob, uri, failed, retry } = useDrawn(picture);
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    if (!blob || sharing) return;
    setSharing(true);
    try {
      if ((await sharePicture(blob)) === 'saved') showToast(he.picture.saved);
    } catch {
      showToast(he.errors.failed, 'error');
    } finally {
      setSharing(false);
    }
  };

  // As tall as fits over the button, down to a small phone.
  const tall = Math.min(Math.max(height * 0.52, 280), 520);
  return (
    <Sheet
      title={he.picture.title}
      subtitle={he.picture.subtitle}
      onClose={close}
      footer={
        failed ? (
          <PillButton
            label={he.errors.retry}
            size="lg"
            wide
            {...testId('picture-retry')}
            onPress={retry}
          />
        ) : (
          <PillButton
            label={blob ? he.picture.share : he.picture.making}
            size="lg"
            wide
            disabled={!blob || sharing}
            aria-busy={!blob}
            icon={<Icon name="share" size={18} color={colors.onPrimary} />}
            {...testId('picture-share')}
            onPress={() => void share()}
          />
        )
      }
    >
      <View
        style={[styles.frame, { height: tall, width: (tall * PICTURE_W) / PICTURE_H }]}
        accessibilityLiveRegion="polite"
      >
        {uri ? (
          <Image
            source={{ uri }}
            style={styles.picture}
            accessibilityRole="image"
            accessibilityLabel={[picture.kicker, picture.name, picture.dates, picture.count].join(
              ', ',
            )}
            {...testId('picture-preview')}
          />
        ) : (
          failed && <Text style={styles.failed}>{he.picture.failed}</Text>
        )}
      </View>
      {/* Drawn from, never seen: the cover cut to the picture's shape. */}
      <View ref={scene} style={styles.source} aria-hidden>
        <Svg
          width={PICTURE_W}
          height={1100}
          viewBox={crop(FOCUS[picture.cover], PICTURE_W, 1100)}
          preserveAspectRatio="xMidYMid slice"
        >
          <WholeCover id={picture.cover} />
        </Svg>
      </View>
    </Sheet>
  );
}

/** Draws the picture, and again when what it says changes. */
function useDrawn(picture: TripPicture) {
  const scene = useRef<ComponentRef<typeof View>>(null);
  const [drawn, setDrawn] = useState<{ blob: Blob; uri: string }>();
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  // By value: every refetch makes a new object that says the same.
  const said = JSON.stringify(picture);
  useEffect(() => {
    let uri: string | undefined;
    let gone = false;
    drawPicture(JSON.parse(said) as TripPicture, scene.current).then(
      (blob) => {
        if (gone) return;
        uri = URL.createObjectURL(blob);
        setDrawn({ blob, uri });
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
      if (uri) URL.revokeObjectURL(uri);
      setDrawn(undefined);
      setFailed(false);
    };
  }, [said, tries]);
  return { scene, ...drawn, failed, retry: () => setTries(tries + 1) };
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    justifyContent: 'center',
    borderRadius: radius.card,
    backgroundColor: colors.ground,
    overflow: 'hidden',
  },
  picture: { width: '100%', height: '100%' },
  failed: { ...type.body, color: colors.inkMuted, textAlign: 'center', padding: space[4] },
  source: { display: 'none' },
});
