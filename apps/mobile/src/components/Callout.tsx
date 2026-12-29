import { StyleSheet, Text, View } from 'react-native';

import { Icon } from './Icon';
import { PillButton } from './PillButton';

import { testId } from '@/lib/testId';
import { colors, radius, space, type } from '@/theme';

interface CalloutAction {
  label: string;
  onPress: () => void;
  testID?: string;
}

/**
 * A tip on `primaryTint`, one per screen: an info icon, a title and one line, and optionally a
 * button that acts on it, with a quiet one beside it that turns it down.
 */
export function Callout({
  title,
  text,
  action,
  second,
}: {
  title: string;
  text?: string;
  action?: CalloutAction;
  second?: CalloutAction;
}) {
  return (
    <View style={styles.callout}>
      <Icon name="info" size={20} color={colors.primaryStrong} />
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        {text && <Text style={styles.text}>{text}</Text>}
        {(action || second) && (
          <View style={styles.actions}>
            {action && (
              <PillButton
                label={action.label}
                size="sm"
                onPress={action.onPress}
                {...testId(action.testID)}
              />
            )}
            {second && (
              <PillButton
                label={second.label}
                variant="quiet"
                size="sm"
                onPress={second.onPress}
                {...testId(second.testID)}
              />
            )}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  callout: {
    flexDirection: 'row',
    gap: space[3],
    padding: space[4],
    borderRadius: radius.card,
    backgroundColor: colors.primaryTint,
  },
  texts: { flex: 1, gap: space[1] },
  title: { ...type.buttonSm, color: colors.primaryStrong },
  text: { ...type.caption, color: colors.primaryStrong },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[2] },
});
