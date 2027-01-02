import {
  AVATAR_COLORS,
  formatIsraeliMobile,
  parseIsraeliMobile,
  PERSON_NAME_MAX,
} from '@yallist/domain';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '@/components/Tap';
import { Avatar } from '@/components/Avatar';
import { Callout } from '@/components/Callout';
import { EmptyState } from '@/components/EmptyState';
import { TextField } from '@/components/Fields';
import { Switch } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { Group, Row } from '@/components/Rows';
import { PillButton } from '@/components/PillButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { showToast } from '@/components/Toast';
import { VersionLine } from '@/components/VersionLine';
import { GoogleButton } from '@/features/auth/GoogleButton';
import { initial } from '@/features/trip/derive';
import { he, itemsCount } from '@/i18n/he';
import { open } from '@/lib/open';
import { testId } from '@/lib/testId';
import { signInWithGoogle } from '@/lib/api';
import { useBag } from '@/state/bag';
import { useAvatar, useProfile, useUpdateProfile, type Profile } from '@/state/profile';
import { useSession } from '@/state/store';
import { avatarSize, colors, layout, size, space, type } from '@/theme';
import { useBreakpoint } from '@/theme/breakpoint';

/**
 * The user's profile and settings: rows under a heading per section. A new setting is a `Row` in its
 * section, or a new section.
 */
export default function ProfileScreen() {
  const profile = useProfile();
  const insets = useSafeAreaInsets();
  const wide = useBreakpoint() !== 'phone';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: (wide ? 32 : space[2]) + insets.top, paddingBottom: 32 + insets.bottom },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeader
        title={he.profile.title}
        titleId="profile-title"
        backLabel={he.profile.back}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />

      {profile.data ? (
        // Keyed: after linking Google it's another user, whose fields start fresh.
        <Settings key={profile.data.id} profile={profile.data} />
      ) : profile.isError ? (
        <EmptyState
          spot="noSignal"
          {...he.states.offline}
          actions={[{ label: he.errors.retry, onPress: () => void profile.refetch() }]}
        />
      ) : (
        <Skeleton style={styles.skeleton}>
          <Skeleton.Card>
            <View style={styles.identity}>
              <Skeleton.Circle size={avatarSize.xxl} />
              <Skeleton.Line width="40%" />
            </View>
            <Skeleton.Line width="25%" />
            <Skeleton.Line height={size.buttonSm} />
          </Skeleton.Card>
          <Skeleton.Card>
            <Skeleton.Line width="25%" />
            <Skeleton.Line height={size.buttonSm} />
          </Skeleton.Card>
        </Skeleton>
      )}
    </ScrollView>
  );
}

function Settings({ profile }: { profile: Profile }) {
  const update = useUpdateProfile();
  const { signIn } = useSession();
  const guest = profile.account.type === 'guest';
  const [name, setName] = useState(profile.displayName);
  const [phone, setPhone] = useState(
    profile.paymentPhone ? formatIsraeliMobile(profile.paymentPhone) : '',
  );
  const [phoneError, setPhoneError] = useState(false);

  const saveName = () => {
    const trimmed = name.trim();
    if (!trimmed) setName(profile.displayName);
    else if (trimmed !== profile.displayName) update.mutate({ displayName: trimmed });
  };

  const savePhone = () => {
    const parsed = phone.trim() ? parseIsraeliMobile(phone) : null;
    setPhoneError(parsed === undefined);
    if (parsed === undefined) return;
    if (parsed) setPhone(formatIsraeliMobile(parsed));
    if (parsed !== profile.paymentPhone) update.mutate({ paymentPhone: parsed });
  };

  const linkGoogle = (idToken: string) =>
    signInWithGoogle(idToken)
      .then(signIn)
      .then(() => showToast(he.profile.linked, 'success'))
      .catch(() => showToast(he.errors.signIn, 'error'));

  const you = (
    <>
      <Group gap={space[4]}>
        <Photo profile={profile} />
        {/* A photo covers the color, so picking one only matters without a photo. */}
        {!profile.avatarUrl && (
          <View
            style={styles.swatches}
            accessibilityRole="radiogroup"
            accessibilityLabel={he.profile.color}
          >
            {AVATAR_COLORS.map((color, i) => {
              const selected = color === profile.avatarColor;
              return (
                <Tap
                  key={color}
                  role="radio"
                  label={he.profile.colorOption(i + 1)}
                  state={{ checked: selected }}
                  onPress={() => selected || update.mutate({ avatarColor: color })}
                  style={(state) => [
                    styles.swatch,
                    state.hovered && styles.swatchHover,
                    selected && styles.swatchOn,
                  ]}
                >
                  <View style={[styles.swatchFill, { backgroundColor: color }]} />
                </Tap>
              );
            })}
          </View>
        )}
        <TextField
          label={he.profile.name}
          hint={he.profile.nameHint}
          value={name}
          onChangeText={setName}
          // Enter blurs the field, so this also saves on submit (once).
          onBlur={saveName}
          maxLength={PERSON_NAME_MAX}
          returnKeyType="done"
        />
      </Group>

      <BagLink />

      <DisplaySettings profile={profile} />

      <Group title={he.profile.payments} gap={space[3]}>
        <TextField
          label={he.profile.phone}
          value={phone}
          onChangeText={(text) => {
            setPhone(text);
            setPhoneError(false);
          }}
          onBlur={savePhone}
          placeholder={he.profile.phonePlaceholder}
          inputMode="tel"
          autoComplete="tel"
          returnKeyType="done"
          // Digits read left to right even in a Hebrew screen.
          style={styles.ltr}
        />
        {phoneError ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {he.profile.phoneInvalid}
          </Text>
        ) : (
          <Text style={styles.caption}>{he.profile.phoneHint}</Text>
        )}
      </Group>
    </>
  );

  const settings = (
    <>
      <Group title={he.profile.account} gap={space[3]}>
        {guest ? (
          <>
            <Row title={he.profile.guest} caption={he.profile.guestHint} />
            <GoogleButton onIdToken={(idToken) => void linkGoogle(idToken)} />
          </>
        ) : (
          <Row title={he.profile.google} caption={profile.account.email ?? undefined} />
        )}
      </Group>

      <Callout {...he.profile.notifications} />

      <Group title={he.profile.feedback}>
        <Row
          link
          title={he.profile.suggest}
          caption={he.profile.suggestHint}
          onPress={() => open('/feedback')}
        />
        <Row
          link
          role="link"
          title={he.profile.privacy}
          caption={he.profile.privacyHint}
          onPress={() => open('/privacy')}
          id="profile-privacy"
        />
      </Group>

      <SignOut guest={guest} />
      <PillButton
        label={he.profile.deleteAccount}
        variant="text"
        {...testId('profile-delete-account')}
        onPress={() => open('/delete-account')}
      />
      <VersionLine />
    </>
  );

  return (
    <>
      {you}
      {settings}
    </>
  );
}

/** The avatar, and changing or removing the photo on it. Without a photo, the color shows. */
function Photo({ profile }: { profile: Profile }) {
  const { change, remove, busy } = useAvatar();
  return (
    <View style={styles.identity}>
      <View>
        <Avatar
          person={{ initial: initial(profile.displayName), photo: profile.avatarUrl ?? undefined }}
          color={profile.avatarColor}
          size={avatarSize.xxl}
          ring={false}
        />
        {busy && (
          <View style={styles.photoBusy}>
            <ActivityIndicator color={colors.onPrimary} />
          </View>
        )}
      </View>
      <View style={styles.actions}>
        <PillButton
          label={profile.avatarUrl ? he.profile.changePhoto : he.profile.addPhoto}
          variant="pill"
          icon={<Icon name="image" size={18} color={colors.primaryStrong} />}
          disabled={busy}
          onPress={() => change.mutate()}
          {...testId('profile-photo-change')}
        />
        {profile.customAvatar && (
          <PillButton
            label={he.profile.removePhoto}
            variant="text"
            disabled={busy}
            onPress={() => remove.mutate()}
            {...testId('profile-photo-remove')}
          />
        )}
      </View>
      <Text style={styles.caption}>{he.profile.photoHint}</Text>
    </View>
  );
}

/** How the app looks, kept in the account so every device agrees: whether items show their icons. */
function DisplaySettings({ profile }: { profile: Profile }) {
  const update = useUpdateProfile();
  return (
    <Group title={he.profile.display}>
      <Row
        title={he.profile.itemIcons}
        caption={he.profile.itemIconsHint}
        end={
          <Switch
            value={profile.showItemIcons}
            onChange={(showItemIcons) => update.mutate({ showItemIcons })}
            label={he.profile.itemIcons}
          />
        }
      />
    </Group>
  );
}

/** Opens my bag (התיק שלי), with how many items it has. */
function BagLink() {
  const bag = useBag().data;
  return (
    <Row
      link
      role="link"
      start={<Icon name="bag" color={colors.inkMuted} />}
      title={he.bag.title}
      caption={bag && bag.length > 0 ? he.bag.row(itemsCount(bag.length)) : he.bag.rowEmpty}
      onPress={() => open('/bag')}
      id="profile-bag"
    />
  );
}

/** Asks first; a guest is warned that signing out loses their trips. */
function SignOut({ guest }: { guest: boolean }) {
  const { signOut } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!confirming) {
    return (
      <PillButton label={he.profile.signOut} variant="danger" onPress={() => setConfirming(true)} />
    );
  }
  return (
    <Group gap={space[3]}>
      <Text style={styles.rowLabel} accessibilityRole="alert">
        {he.profile.signOutConfirm}
      </Text>
      {guest && <Text style={styles.caption}>{he.profile.signOutGuest}</Text>}
      <View style={styles.actions}>
        <PillButton
          label={he.profile.signOutYes}
          variant="pill"
          disabled={busy}
          onPress={() => {
            setBusy(true);
            // The (app) layout then redirects to the login screen.
            void signOut();
          }}
        />
        <PillButton label={he.profile.cancel} variant="text" onPress={() => setConfirming(false)} />
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  content: {
    width: '100%',
    maxWidth: layout.wideMax,
    alignSelf: 'center',
    paddingHorizontal: space.screen,
    gap: space.group,
  },
  hover: { opacity: 0.8 },
  skeleton: { gap: space[4] },
  identity: { alignItems: 'center', gap: space[2] },
  photoBusy: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: avatarSize.xxl / 2,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[2] },
  swatch: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: size.avatar / 2,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 3,
  },
  swatchHover: { borderColor: colors.line },
  swatchOn: { borderColor: colors.primary },
  swatchFill: { flex: 1, borderRadius: size.avatar / 2 },
  ltr: { writingDirection: 'ltr', textAlign: 'right' },
  rowLabel: { ...type.row, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  error: { ...type.caption, fontFamily: type.row.fontFamily, color: colors.brandStrong },
  actions: { flexDirection: 'row', gap: space[2] },
});
