import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './Icon';
import { Surface } from './Surface';

import { he } from '@/i18n/he';
import { unlock } from '@/lib/open';
import { testId } from '@/lib/testId';
import { colors, radius, type } from '@/theme';
import { useBreakpoint } from '@/theme/breakpoint';

const TITLE_ID = 'sheet-title';

/** Web-only dialog semantics; react-native-web forwards these to the DOM. */
const dialogProps =
  Platform.OS === 'web'
    ? ({ role: 'dialog', 'aria-modal': true, 'aria-labelledby': TITLE_ID } as object)
    : { accessibilityViewIsModal: true };

/**
 * Floating white sheet with a grabber, inset 8 from the screen edges. Rendered by modal routes
 * (`presentation: 'transparentModal'`) over a scrim; `footer` stays pinned at the bottom.
 * On tablet and desktop it becomes a centered dialog sized to its content.
 */
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  footer,
  top = 64,
  titleSize = type.section.fontSize,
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
  titleSize?: number;
  gap?: number;
  /** For a sheet that moves focus to its title, as its content changes under it. */
  titleRef?: Ref<ComponentRef<typeof Text>>;
}) {
  const insets = useSafeAreaInsets();
  const dialog = useBreakpoint() !== 'phone';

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
          <View style={[styles.sheet, dialog ? styles.dialog : styles.fill]} {...dialogProps}>
            {dialog ? (
              <View style={styles.dialogTop} />
            ) : (
              <View style={styles.grabberRow}>
                <View style={styles.grabber} />
              </View>
            )}
            {/* Pinned: only the body scrolls, so the title and X stay in reach. */}
            <View style={[styles.header, !subtitle && { alignItems: 'center' }]}>
              <View style={styles.titles}>
                <Text
                  ref={titleRef}
                  {...(titleRef && Platform.OS === 'web' ? { tabIndex: -1 } : {})}
                  nativeID={TITLE_ID}
                  style={[styles.title, { fontSize: titleSize, lineHeight: titleSize + 4 }]}
                  accessibilityRole="header"
                >
                  {title}
                </Text>
                {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={he.close}
                {...testId('sheet-close')}
                onPress={() => onClose()}
                style={styles.close}
              >
                <Icon name="close" />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={[styles.body, { gap, paddingTop: gap }]}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
            >
              {children}
            </ScrollView>
            {footer && <View style={styles.footer}>{footer}</View>}
          </View>
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  // Centers the sheet on wide (web) screens; absolute insets alone would pin it to one side.
  frame: { position: 'absolute', start: 8, end: 8, alignItems: 'center' },
  dialogFrame: { top: 32, bottom: 32, start: 24, end: 24, justifyContent: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 560,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  // Sized to content, scrolling only past the window height.
  fill: { flex: 1 },
  dialog: { maxHeight: '100%' },
  dialogTop: { height: 14 },
  grabberRow: { alignItems: 'center', paddingTop: 10 },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line },
  body: { paddingHorizontal: 20, paddingBottom: 20 },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titles: { flex: 1, gap: 4 },
  title: { fontFamily: type.section.fontFamily, color: colors.ink },
  subtitle: { ...type.caption, color: colors.inkMuted },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.ground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, gap: 4 },
});
