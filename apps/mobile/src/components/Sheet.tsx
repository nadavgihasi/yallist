import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './Icon';
import { Surface } from './Surface';
import { Tap } from './Tap';

import { he } from '@/i18n/he';
import { unlock } from '@/lib/open';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, motion, radius, space, type } from '@/theme';
import { useBreakpoint } from '@/theme/breakpoint';

const TITLE_ID = 'sheet-title';

/** Web-only dialog semantics; react-native-web forwards these to the DOM. */
const dialogProps =
  Platform.OS === 'web'
    ? ({ role: 'dialog', 'aria-modal': true, 'aria-labelledby': TITLE_ID } as object)
    : { accessibilityViewIsModal: true };

/**
 * Floating white sheet with a grabber, inset 8 from the screen edges. Rendered by modal routes
 * (`presentation: 'transparentModal'`) over a scrim. It is as tall as what's in it, up to `top`
 * from the top of the screen; past that the body scrolls and `footer` stays pinned.
 * On tablet and desktop it becomes a centered dialog.
 */
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  footer,
  top = 64,
  gap = 20,
  titleRef,
}: {
  title: string;
  subtitle?: string;
  /** Called with no arguments (not the press event). */
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  top?: number;
  gap?: number;
  /** For a sheet that moves focus to its title, as its content changes under it. */
  titleRef?: Ref<ComponentRef<typeof Text>>;
}) {
  const insets = useSafeAreaInsets();
  const dialog = useBreakpoint() !== 'phone';

  const entrance = useEntrance();

  // Back on the screen under it, what opened this sheet works again at once.
  useEffect(() => unlock, []);

  // Only the sheet on top: Escape would close the ones under it too.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'web') return;
      const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.isComposing && onClose();
      // Capture: react-native-web's TextInput stops keydown from bubbling, so a sheet whose field
      // has focus (add item autofocuses one) would otherwise ignore Escape.
      window.addEventListener('keydown', onKey, true);
      return () => window.removeEventListener('keydown', onKey, true);
    }, [onClose]),
  );

  return (
    <Surface on="white">
      <View style={styles.root}>
        {/* Pointer-only dismiss; the close button is the accessible way out. */}
        <Pressable
          style={styles.scrim}
          onPress={() => onClose()}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          {...(Platform.OS === 'web' ? ({ tabIndex: -1, 'aria-hidden': true } as object) : {})}
        />
        <View
          style={[
            styles.frame,
            dialog ? styles.dialogFrame : { top: top + insets.top, bottom: 8 + insets.bottom },
          ]}
          pointerEvents="box-none"
        >
          <Animated.View style={[styles.sheet, entrance]} {...dialogProps}>
            {dialog ? (
              <View style={styles.dialogTop} />
            ) : (
              <View style={styles.grabberRow}>
                <View style={styles.grabber} />
              </View>
            )}
            {/* Pinned: only the body scrolls, so the title and X stay in reach. */}
            <View style={styles.header}>
              <View style={styles.titles}>
                <Text
                  ref={titleRef}
                  {...(titleRef && Platform.OS === 'web' ? { tabIndex: -1 } : {})}
                  nativeID={TITLE_ID}
                  style={styles.title}
                  accessibilityRole="header"
                >
                  {title}
                </Text>
                {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
              </View>
              <Tap
                label={he.close}
                testID="sheet-close"
                onPress={() => onClose()}
                style={styles.close}
              >
                <Icon name="close" size={24} />
              </Tap>
            </View>
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[
                styles.body,
                !!footer && styles.bodyOverFooter,
                { gap, paddingTop: gap },
              ]}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
            >
              {children}
            </ScrollView>
            {footer && <View style={styles.footer}>{footer}</View>}
          </Animated.View>
        </View>
      </View>
    </Surface>
  );
}

/** Rises 24px and appears; under reduced motion it only fades. */
function useEntrance() {
  const reduced = useReducedMotion();
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(
      withTiming(1, {
        duration: motion.base,
        easing: Easing.bezier(...motion.easing.out),
        // The fade stays under reduced motion, which would otherwise skip it.
        reduceMotion: ReduceMotion.Never,
      }),
    );
  }, [shown]);
  return useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: reduced ? 0 : 24 * (1 - shown.get()) }],
  }));
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  // Centers the sheet on wide (web) screens; absolute insets alone would pin it to one side.
  frame: {
    position: 'absolute',
    start: 8,
    end: 8,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  dialogFrame: { top: 32, bottom: 32, start: 24, end: 24, justifyContent: 'center' },
  sheet: {
    width: '100%',
    maxHeight: '100%',
    maxWidth: 560,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  dialogTop: { height: 14 },
  grabberRow: { alignItems: 'center', paddingTop: 10 },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line },
  // As tall as what's in it, and shrinking to scroll when that is more than there's room for.
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { paddingHorizontal: space.screen, paddingBottom: space[5] },
  // The footer has room above it of its own.
  bodyOverFooter: { paddingBottom: space[2] },
  header: {
    paddingHorizontal: space.screen,
    paddingTop: space[3],
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titles: { flex: 1, gap: 4 },
  title: { ...type.section, color: colors.ink },
  subtitle: { ...type.caption, color: colors.inkMuted },
  // A 44px target around the 24px ✕, which starts at the side's edge and on the title's line.
  close: {
    width: space.touch,
    height: space.touch,
    marginEnd: -10,
    marginVertical: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, gap: 4 },
});
