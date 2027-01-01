import { PERSON_NAME_MAX } from '@yallist/domain';
import { Link, Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarStack } from '@/components/Avatar';
import { Input } from '@/components/Fields';
import { Card } from '@/components/ListGroup';
import { Logo } from '@/components/Logo';
import { PillButton } from '@/components/PillButton';
import { StatusRing } from '@/components/StatusRing';
import { showToast } from '@/components/Toast';
import { VersionLine } from '@/components/VersionLine';
import { GoogleButton } from '@/features/auth/GoogleButton';
import { he } from '@/i18n/he';
import { signInAsGuest, signInWithGoogle, type AuthResult } from '@/lib/api';
import { testId } from '@/lib/testId';
import { useSession } from '@/state/store';
import { colors, layout, radius, size, space, type } from '@/theme';

export default function Login() {
  const { me, signIn } = useSession();
  // Where a deep link was headed before it was sent here; only paths inside the app.
  const { next } = useLocalSearchParams<{ next?: string }>();
  const target = (next?.startsWith('/') && !next.startsWith('//') ? next : '/') as Href;
  const insets = useSafeAreaInsets();
  const [askName, setAskName] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  if (me) return <Redirect href={target} />;

  const enter = (request: Promise<AuthResult>) => {
    setBusy(true);
    request
      .then(signIn)
      .then(() => router.replace(target))
      .catch(() => {
        setBusy(false);
        showToast(he.errors.signIn, 'error');
      });
  };

  const start = () => {
    const trimmed = name.trim();
    if (trimmed && !busy) enter(signInAsGuest(trimmed));
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: 88 + insets.top, paddingBottom: 32 + insets.bottom },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.intro}>
          <Logo />
          <Text style={styles.title} accessibilityRole="header">
            {he.login.title}
          </Text>
          <Text style={styles.subtitle}>{he.login.subtitle}</Text>
        </View>

        <Sample />

        <View style={styles.actions}>
          {askName ? (
            <>
              <Input
                value={name}
                onChangeText={setName}
                onSubmitEditing={start}
                placeholder={he.login.namePlaceholder}
                maxLength={PERSON_NAME_MAX}
                accessibilityLabel={he.login.nameLabel}
                {...testId('login-name')}
                autoFocus
                returnKeyType="go"
                style={styles.input}
              />
              <PillButton
                label={busy ? he.login.starting : he.login.start}
                {...testId('login-start')}
                size="lg"
                wide
                disabled={!name.trim() || busy}
                onPress={start}
              />
              <PillButton
                label={he.login.otherWays}
                variant="quiet"
                wide
                disabled={busy}
                onPress={() => setAskName(false)}
              />
            </>
          ) : (
            <>
              <PillButton
                label={he.login.withName}
                {...testId('login-guest')}
                size="lg"
                wide
                onPress={() => setAskName(true)}
              />
              <GoogleButton onIdToken={(idToken) => enter(signInWithGoogle(idToken))} />
            </>
          )}
        </View>
        <View style={styles.footer}>
          <Link href="/privacy" style={styles.footerLink} {...testId('login-privacy')}>
            {he.login.privacy}
          </Link>
          <VersionLine />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** A static list card showing what a trip looks like (login.html). */
function Sample() {
  const s = he.login.sample;
  return (
    <Card accessibilityLabel={s.label}>
      <View style={styles.sampleHead}>
        <View style={styles.texts}>
          <Text style={styles.itemTitle}>{s.trip}</Text>
          <Text style={styles.caption}>{s.meta}</Text>
        </View>
        <AvatarStack people={s.members.map((initial) => ({ initial }))} max={2} />
      </View>
      {s.items.map(([item, caption]) => (
        <View key={item} style={styles.row}>
          <StatusRing state="done" label={s.done} />
          <View style={styles.texts}>
            <Text style={styles.itemTitle}>{item}</Text>
            <Text style={styles.caption}>{caption}</Text>
          </View>
        </View>
      ))}
      <View style={styles.row}>
        <StatusRing state="open" />
        <View style={styles.texts}>
          <Text style={styles.itemTitle}>{s.open[0]}</Text>
          <Text style={styles.caption}>{s.open[1]}</Text>
        </View>
        {/* Only a picture of the button: the card is an example. */}
        <View style={styles.claim}>
          <Text style={styles.claimText}>{s.claim}</Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: layout.contentMax,
    alignSelf: 'center',
    paddingHorizontal: space.screen,
    gap: 32,
  },
  intro: { alignItems: 'center', gap: space[3] },
  title: { ...type.sectionTitle, color: colors.ink, marginTop: space[4], textAlign: 'center' },
  subtitle: { ...type.body, color: colors.inkMuted, maxWidth: 300, textAlign: 'center' },
  sampleHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  texts: { flexShrink: 1, flexGrow: 1, gap: space[1] },
  itemTitle: { ...type.itemTitle, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: space.touch },
  claim: {
    height: space.touch,
    paddingHorizontal: space[5],
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    justifyContent: 'center',
  },
  claimText: { ...type.buttonSm, color: colors.primaryStrong },
  // Pinned to the bottom of the screen when the content is short (login.html `margin-top: auto`).
  actions: { marginTop: 'auto', gap: space[3] },
  footer: { alignItems: 'center', gap: space[2] },
  footerLink: { ...type.caption, color: colors.inkMuted, textDecorationLine: 'underline' },
  input: {
    minHeight: size.buttonLg,
    paddingHorizontal: space[5],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
    ...type.body,
    color: colors.ink,
  },
});
