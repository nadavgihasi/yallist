import { COVER_IDS } from '@yallist/domain';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { NavBar } from '@/components/NavBar';
import { tripScene } from '@/components/scene/geometry';
import { Scene } from '@/components/scene/Scene';
import { Strip } from '@/components/scene/Strip';
import { sunOf } from '@/components/scene/sun';
import { addDays, today } from '@/lib/dates';
import { colors } from '@/theme';

const PLACES = [
  { id: 'trip', label: 'הטיול' },
  { id: 'list', label: 'הרשימה', count: 11, spoken: 'הרשימה, חסרים 11 דברים' },
  { id: 'money', label: 'הכסף' },
  { id: 'people', label: 'החברים' },
] as const;
type PlaceId = (typeof PLACES)[number]['id'];

/** Dev-only: every cover as a trip's header, from three weeks before the trip to its last day. */
export default function ScenesPreview() {
  const [place, setPlace] = useState<PlaceId>('trip');
  if (!__DEV__) return <Redirect href="/" />;
  const now = today();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {[320, 390].map((width) => (
        <View key={width} style={{ width }}>
          <Strip width={width} />
          <NavBar places={PLACES} value={place} onChange={setPlace} label="הטיול" />
        </View>
      ))}
      {COVER_IDS.map((cover) => (
        <View key={cover} style={styles.row}>
          {[21, 8, 2, 1, 0, -1].map((days) => {
            const start = addDays(now, days);
            return (
              <Scene
                key={days}
                cover={cover}
                sun={sunOf(start, days === 0 ? start : addDays(start, 2), now)}
                width={390}
                {...tripScene(390)}
              />
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  content: { gap: 24 },
  row: { flexDirection: 'row', gap: 16 },
});
