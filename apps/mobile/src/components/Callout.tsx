import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from './Icon';
import { PillButton } from './PillButton';
import { Box, NextCard } from './Rows';
import { useSurface } from './Surface';

import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

interface CalloutAction {
  label: string;
  onPress: () => void;
  testID?: string;
  /** Where the label alone doesn't say what it acts on. */
  accessibilityLabel?: string;
}

/** A line that stays one: `head` is cut short, what's around it never is. */
interface CalloutLine {
  lead?: string;
  head: string;
  tail?: string;
  /** `head` starts in English: it's cut at its own end. */
  ltr?: boolean;
}

function Line({ line }: { line: string | CalloutLine }) {
  if (typeof line === 'string') return <Text style={styles.text}>{line}</Text>;
  return (
    <View style={styles.line}>
      {line.lead && <Text style={[styles.text, styles.whole]}>{line.lead}</Text>}
      <Text style={[styles.text, styles.cut, line.ltr && styles.ltr]} numberOfLines={1}>
        {line.head}
      </Text>
      {!!line.tail && <Text style={[styles.text, styles.whole]}>{line.tail}</Text>}
    </View>
  );
}

/**
 * A tip, one per screen, white on paper and a paper box on white: an info icon, a title and one line, and optionally a
 * button that acts on it, with a quiet one beside it that turns it down, or an X that does.
 */
export function Callout({
  title,
  text,
  more,
  action,
  second,
  onClose,
}: {
  title: string;
  text?: string | CalloutLine;
  /** A second line under `text`. */
  more?: string | CalloutLine;
  action?: CalloutAction;
  second?: CalloutAction;
  /** An X at the end of the title; its label says what it puts away. */
  onClose?: CalloutAction;
}) {
  const onPaper = useSurface() === 'paper';
  const tip = (
    <View style={styles.callout}>
      <Icon name="info" size={20} color={colors.inkMuted} />
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{title}</Text>
          {onClose && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={onClose.label}
              onPress={onClose.onPress}
              style={styles.close}
              {...testId(onClose.testID)}
            >
              <Icon name="close" size={20} color={colors.inkMuted} />
            </Pressable>
          )}
        </View>
        {text && <Line line={text} />}
        {more && <Line line={more} />}
        {(action || second) && (
          <View style={styles.actions}>
            {action && (
              <PillButton
                label={action.label}
                onPress={action.onPress}
                accessibilityLabel={action.accessibilityLabel}
                {...testId(action.testID)}
              />
            )}
            {second && (
              <PillButton
                label={second.label}
                variant="text"
                onPress={second.onPress}
                {...testId(second.testID)}
              />
            )}
          </View>
        )}
      </View>
    </View>
  );
  return onPaper ? <NextCard>{tip}</NextCard> : <Box style={styles.box}>{tip}</Box>;
}

const styles = StyleSheet.create({
  // With the card's own padding, what's in it starts where the rows do.
  callout: { flexDirection: 'row', gap: space[3], padding: space[1] },
  box: { padding: space[3] },
  texts: { flex: 1, gap: space[1] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  title: { ...type.action, color: colors.ink, flex: 1 },
  // A 44px target that doesn't make the title's row taller, at the card's corner.
  close: {
    width: space.touch,
    height: space.touch,
    marginVertical: -space[3],
    marginEnd: -space[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { flexDirection: 'row', gap: space[1] },
  cut: { flexShrink: 1, minWidth: 0 },
  whole: { flexShrink: 0 },
  ltr: { writingDirection: 'ltr' },
  text: { ...type.caption, color: colors.inkMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[2] },
});
