import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './Icon';

import { testId } from '@/lib/testId';
import { colors, fonts, shadow, space } from '@/theme';

/** How long a toast with a button stays up. */
export const ACTION_MS = 6000;

type Tone = 'neutral' | 'success' | 'error';
/** A button on the toast, such as undo; pressing it closes the toast. */
interface ToastAction {
  label: string;
  /** What a screen reader says, when the label alone doesn't say what it's about. */
  spoken?: string;
  onPress: () => void;
}
interface Message {
  text: string;
  tone: Tone;
  action?: ToastAction;
}

let show: Dispatch<SetStateAction<Message | undefined>> | undefined;

/**
 * A short message at the top of the screen: `success` adds an orange check, `error` (a change
 * the server rejected, a failed sign-in) an alert icon and interrupts screen readers. `action`
 * adds a button, such as undo, and leaves the toast up longer. Returns what takes this message
 * down early, for when it stops being true; a later one stays.
 */
export function showToast(text: string, tone: Tone = 'neutral', action?: ToastAction): () => void {
  const message = { text, tone, action };
  show?.(message);
  return () => show?.((now) => (now === message ? undefined : now));
}

/** Renders `showToast` messages; mount once, at the root. */
export function Toast() {
  const insets = useSafeAreaInsets();
  // A new object each time, so the same message twice restarts the timer.
  const [message, setMessage] = useState<Message>();

  useEffect(() => {
    show = setMessage;
    return () => {
      show = undefined;
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    // iOS has no live regions.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message.text);
    // Only this one: the next may have been shown in the same moment, before this timer is cleared.
    const timer = setTimeout(
      () => setMessage((now) => (now === message ? undefined : now)),
      message.action ? ACTION_MS : 3500,
    );
    return () => clearTimeout(timer);
  }, [message]);

  const error = message?.tone === 'error';
  const pill = message && (
    <View style={styles.toast}>
      {message.tone !== 'neutral' && (
        <View style={styles.icon}>
          {error ? (
            <Icon name="alert" size={18} color={colors.onPrimary} />
          ) : (
            <Icon name="check" size={18} color={colors.brand} />
          )}
        </View>
      )}
      <Text style={styles.text}>{message.text}</Text>
      {message.action && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={message.action.spoken}
          onPress={() => {
            // First, or it would take down a toast that the press shows.
            setMessage(undefined);
            message.action?.onPress();
          }}
          style={styles.action}
          {...testId('toast-action')}
        >
          <Text style={styles.actionText}>{message.action.label}</Text>
        </Pressable>
      )}
    </View>
  );
  return (
    <View style={[styles.wrap, { top: 12 + insets.top }]} pointerEvents="box-none">
      {/* Always there: a live region that comes with its text often isn't read. */}
      <View role="status" accessibilityLiveRegion="polite" pointerEvents="box-none">
        {!error && pill}
      </View>
      {error && (
        <View role="alert" accessibilityLiveRegion="assertive" pointerEvents="box-none">
          {pill}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', start: 16, end: 16, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.ink,
    ...shadow.float,
  },
  text: {
    flexShrink: 1,
    color: colors.onPrimary,
    fontFamily: fonts.bold,
    fontSize: 15,
    textAlign: 'center',
  },
  // Whole beside a long text.
  icon: { flexShrink: 0 },
  // A finger's size, in the room the toast's own padding has.
  action: {
    minHeight: space.touch,
    minWidth: space.touch,
    marginVertical: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: colors.primaryTint, fontFamily: fonts.bold, fontSize: 15 },
});
