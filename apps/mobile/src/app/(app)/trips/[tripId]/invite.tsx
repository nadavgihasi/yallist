import { useLocalSearchParams } from 'expo-router';
import { Platform, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AvatarStack } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { showToast } from '@/components/Toast';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { toAvatar } from '@/features/trip/derive';
import { lastGroup } from '@/features/trip/lastGroup';
import { PictureButton } from '@/features/trip/PictureButton';
import { andMore, fitNames, he, joinNames } from '@/i18n/he';
import { isolate, startsLtr } from '@/lib/bidi';
import { invitePayload } from '@/lib/invite';
import { againMessage, inviteMessage } from '@/lib/share';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import { useMe } from '@/state/store';
import { useTrip, useTrips } from '@/state/trips';
import { avatarSize, colors, radius, space, type } from '@/theme';

/** Copies where the browser can (web); false where it can't. */
async function copy(text: string) {
  if (!navigator.clipboard) return false;
  await navigator.clipboard.writeText(text);
  return true;
}

/**
 * The invite sheet, where every "invite friends" button leads: the exact message that will be
 * shared, its link inside, then a button to share it. Where the browser can't share, it copies
 * the message instead; the link alone can be copied too. A trip started from another also names
 * who from that one has yet to join, and leads with WhatsApp.
 */
export default function Invite() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const close = useCloseSheet(tripId);
  const data = useTrip(tripId);
  const me = useMe();
  // The heavy list is only needed for a trip started from another one.
  const trips = useTrips({ subscribed: !!data?.trip.startedFrom });
  if (!data) return null;
  const group = lastGroup(data, trips.data?.trips ?? [], me.userId);

  const link = tripInviteUrl(data.inviteToken);
  const message = (group ? againMessage : inviteMessage)(data.trip, link);

  const share = async () => {
    try {
      await Share.share(invitePayload(message));
    } catch (e) {
      // Closing the share sheet isn't a failure: don't copy behind the user's back.
      if (e instanceof Error && e.name === 'AbortError') return;
      if (await copy(message).catch(() => false)) showToast(he.invite.messageCopied);
    }
  };
  const copyLink = async () => {
    if (await copy(link).catch(() => false)) showToast(he.people.copied);
  };

  return (
    <Sheet
      title={he.invite.title}
      subtitle={he.invite.subtitle}
      onClose={close}
      footer={
        <View style={styles.footer}>
          {group ? (
            <>
              <PillButton
                label={he.invite.whatsApp}
                size="lg"
                wide
                icon={<Icon name="share" size={18} color={colors.onPrimary} />}
                {...testId('invite-whatsapp')}
                onPress={() => void shareToWhatsApp(message)}
              />
              <PillButton
                label={he.invite.otherShare}
                variant="quiet"
                wide
                {...testId('invite-share')}
                onPress={() => void share()}
              />
            </>
          ) : (
            <PillButton
              label={he.invite.send}
              size="lg"
              wide
              icon={<Icon name="userPlus" size={18} color={colors.onPrimary} />}
              {...testId('invite-share')}
              onPress={() => void share()}
            />
          )}
          {Platform.OS === 'web' && (
            <PillButton
              label={he.invite.copyLink}
              variant="quiet"
              wide
              {...testId('invite-copy-link')}
              onPress={() => void copyLink()}
            />
          )}
          <PictureButton tripId={tripId} id="invite-picture" wide />
        </View>
      }
    >
      {group && <LastGroup {...group} />}
      {/* The message as it will arrive: a chat bubble, selectable to copy by hand. */}
      <View style={styles.bubble}>
        <Text style={styles.message} selectable {...testId('invite-message')}>
          {message}
        </Text>
      </View>
      <Text style={styles.link} selectable numberOfLines={1} {...testId('invite-link')}>
        {link}
      </Text>
    </Sheet>
  );
}

/** Who came last time and hasn't joined this one. Nobody is added by showing them. */
function LastGroup({ name, members }: NonNullable<ReturnType<typeof lastGroup>>) {
  const narrow = useWindowDimensions().width < 360;
  const names = members.map((m) => m.displayName);
  const shown = fitNames(names, narrow ? 22 : 30);
  const more = names.length - shown.length;
  // One name keeps its own direction, so an English one is cut at its end.
  const list =
    shown.length === 1
      ? shown[0]!
      : more > 0
        ? shown.map(isolate).join(', ')
        : joinNames(shown.map(isolate));
  return (
    <View style={styles.group} {...testId('invite-last-group')}>
      <View aria-hidden importantForAccessibility="no-hide-descendants">
        <AvatarStack people={members.map(toAvatar)} max={5} size={avatarSize.md} />
      </View>
      {/* Wraps before it cuts: the old trip's name, then the names. */}
      <View style={styles.who}>
        {/* Two lines: cut in one, a long English name would lose its start, not its end. */}
        <Text style={[styles.names, styles.from]} numberOfLines={2}>
          {he.invite.lastGroup(name)}
        </Text>
        <View style={styles.list}>
          <Text
            style={[styles.names, styles.cut, shown.length === 1 && startsLtr(list) && styles.ltr]}
            numberOfLines={1}
          >
            {list}
          </Text>
          {/* Apart from the names, so a long one is cut and the count never is. */}
          {more > 0 && (
            <Text style={[styles.names, styles.more]} numberOfLines={1}>
              {andMore(more)}
            </Text>
          )}
        </View>
      </View>
      <Text style={styles.note}>{he.invite.nobodyAdded}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space[2], alignItems: 'flex-start' },
  who: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[1], maxWidth: '100%' },
  from: { maxWidth: '100%' },
  list: { flexDirection: 'row', gap: space[1], maxWidth: '100%' },
  names: { ...type.itemTitle, color: colors.ink },
  cut: { flexShrink: 1, minWidth: 0 },
  more: { flexShrink: 0 },
  ltr: { writingDirection: 'ltr' },
  note: { ...type.caption, color: colors.inkMuted },
  footer: { gap: space[2] },
  bubble: {
    alignSelf: 'stretch',
    padding: space[4],
    borderRadius: radius.card,
    borderTopStartRadius: space[1],
    backgroundColor: colors.primaryTint,
  },
  message: { ...type.body, color: colors.ink, writingDirection: 'rtl' },
  link: { ...type.caption, color: colors.inkMuted, textAlign: 'center', writingDirection: 'ltr' },
});
