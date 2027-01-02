import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from './Icon';
import { Tap } from './Tap';

import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

/** The top of a screen outside a trip, on the paper: the way back, its name and one thing more. */
export function ScreenHeader({
  title,
  caption,
  onBack,
  backLabel,
  backId,
  titleId,
  end,
}: {
  title: string;
  caption?: string;
  /** Home has nowhere to go back to. */
  onBack?: () => void;
  backLabel?: string;
  backId?: string;
  titleId?: string;
  end?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      {onBack && (
        <Tap
          label={backLabel}
          onPress={onBack}
          style={(state) => [styles.back, (state.hovered || state.pressed) && styles.pressed]}
          {...testId(backId)}
        >
          <Icon name="back" size={28} strokeWidth={2.5} />
        </Tap>
      )}
      <View style={styles.titles}>
        <Text style={styles.title} accessibilityRole="header" {...testId(titleId)}>
          {title}
        </Text>
        {!!caption && <Text style={styles.caption}>{caption}</Text>}
      </View>
      {end}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: space.touch },
  // The arrow as drawn, not its target, is on the rows' edge.
  back: { marginStart: -space[4], alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  titles: { flex: 1, minWidth: 0 },
  title: { ...type.headline, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
});
