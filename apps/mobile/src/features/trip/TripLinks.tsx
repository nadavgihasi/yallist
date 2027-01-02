import { meetupLinks, meetupTarget, parseMapLink } from '@yallist/domain';
import * as Linking from 'expo-linking';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Row } from '@/components/Rows';
import { PillButton } from '@/components/PillButton';
import { showToast } from '@/components/Toast';
import { he } from '@/i18n/he';
import { startsLtr } from '@/lib/bidi';
import { calendarUrl } from '@/lib/calendarUrl';
import { formatShort } from '@/lib/dates';
import { open } from '@/lib/open';
import { testId } from '@/lib/testId';
import { siteUrl } from '@/lib/tripInviteUrl';
import { useToday } from '@/lib/useToday';
import type { TripData } from '@/state/types';
import { colors, radius, size, space, type } from '@/theme';

import { hasStay, noteParts, type StayHour } from './stay';

type Trip = TripData['trip'];

/**
 * The native app where one is installed (Waze, Google Maps, Photos); a new tab on web, where
 * expo-linking would replace the app's page instead.
 */
export function openLink(url: string) {
  if (Platform.OS === 'web') return void window.open(url, '_blank', 'noopener');
  Linking.openURL(url).catch(() => showToast(he.errors.failed, 'error'));
}

const openMeetup = (tripId: string) =>
  open({ pathname: '/trips/[tripId]/meetup', params: { tripId } });

/** A pasted link says nothing to read: it shows as "a place on the map", as a picked point does. */
const shownPlace = (place: string | undefined) =>
  place && !parseMapLink(place) ? place : he.links.mapLink;

/**
 * A section of the ניהול tab (below who's coming): its title, what's set (`children`) and, for organizers, a button
 * to edit it. Unset, organizers get one row: what it's for and a button to add it; everyone else
 * sees nothing.
 */
function Section({
  title,
  icon,
  set,
  hint,
  addLabel,
  editLabel,
  organizer,
  sheet,
  tripId,
  id,
  children,
}: {
  title: string;
  icon: IconName;
  set: boolean;
  hint: string;
  addLabel: string;
  editLabel: string;
  organizer: boolean;
  sheet: 'meetup' | 'stay' | 'album';
  tripId: string;
  /** testID prefix: `${id}-add`, `${id}-edit`. */
  id: string;
  children: ReactNode;
}) {
  if (!set && !organizer) return null;
  const edit = () => open({ pathname: `/trips/[tripId]/${sheet}`, params: { tripId } });
  if (!set) {
    // Unset: one compact row, so the tab stays short.
    return (
      <Row
        start={<Icon name={icon} color={colors.inkMuted} />}
        title={title}
        caption={hint}
        end={
          <PillButton
            label={he.links.add}
            accessibilityLabel={addLabel}
            variant="pill"
            icon={<Icon name="plus" size={16} color={colors.primaryStrong} />}
            {...testId(`${id}-add`)}
            onPress={edit}
          />
        }
      />
    );
  }
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Icon name={icon} color={colors.inkMuted} />
        <Text style={[styles.title, styles.grow]}>{title}</Text>
        {organizer && (
          <PillButton
            label={he.links.edit}
            accessibilityLabel={editLabel}
            variant="text"
            icon={<Icon name="pencil" size={16} color={colors.primaryStrong} />}
            {...testId(`${id}-edit`)}
            onPress={edit}
          />
        )}
      </View>
      {children}
    </View>
  );
}

/** The ways to a place: Waze and Google Maps, or the map link it was given as. */
function PlaceButtons({
  links,
  id,
}: {
  links: NonNullable<ReturnType<typeof meetupLinks>>;
  /** testID prefix: `${id}-link`, or `${id}-waze` and `${id}-maps`. */
  id: string;
}) {
  if ('link' in links) {
    return (
      <PillButton
        label={he.links.openLink}
        variant="pill"
        {...testId(`${id}-link`)}
        onPress={() => openLink(links.link)}
      />
    );
  }
  return (
    <View style={styles.row}>
      <PillButton
        label={he.links.waze}
        variant="pill"
        {...testId(`${id}-waze`)}
        onPress={() => openLink(links.waze)}
        style={styles.grow}
      />
      <PillButton
        label={he.links.maps}
        variant="pill"
        {...testId(`${id}-maps`)}
        onPress={() => openLink(links.maps)}
        style={styles.grow}
      />
    </View>
  );
}

/** Whether anything about the meeting is set. */
export const hasMeetup = ({ meetupText, meetupPoint, meetupTime }: Trip) =>
  meetupLinks(meetupText, meetupPoint) !== undefined || Boolean(meetupTime);

/** When and where the group meets: the hour, and the place with buttons to navigate there in Waze or Google Maps. */
export function MeetupSection({ trip, organizer }: { trip: Trip; organizer: boolean }) {
  const { meetupText, meetupPoint, meetupTime } = trip;
  const links = meetupLinks(meetupText, meetupPoint);
  return (
    <Section
      title={he.links.meetup}
      icon="pin"
      set={hasMeetup(trip)}
      hint={he.links.meetupEmpty}
      addLabel={he.links.addMeetup}
      editLabel={he.links.editMeetup}
      organizer={organizer}
      sheet="meetup"
      tripId={trip.id}
      id="trip-meetup"
    >
      {meetupTime && (
        <Text style={styles.title} {...testId('trip-meetup-hour')}>
          {he.links.meetupAt(meetupTime)}
        </Text>
      )}
      {links && (
        <Text style={styles.text} {...testId('trip-meetup-text')}>
          {shownPlace(trip.meetupText)}
        </Text>
      )}
      {links && <PlaceButtons links={links} id="trip-meetup" />}
    </Section>
  );
}

/**
 * A text that opens `url`. On the web it is a real link: react-native-web's `onPress` on a text
 * doesn't answer the keyboard.
 */
const linkTo = (url: string) =>
  Platform.OS === 'web'
    ? ({ href: url, hrefAttrs: { target: 'blank', rel: 'noopener' } } as object)
    : { accessibilityRole: 'link' as const, onPress: () => openLink(url) };

/** A note with its links to booking sites to tap. Any other link stays text, to copy. */
function Note({ text }: { text: string }) {
  return (
    <Text style={styles.note} selectable {...testId('trip-stay-note')}>
      {noteParts(text).map(({ text: part, url }, i) =>
        url ? (
          <Text key={i} style={styles.noteLink} {...linkTo(url)}>
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

/** Where the group sleeps: the place and the way there, the hours, and the note. */
export function StaySection({ trip, organizer }: { trip: Trip; organizer: boolean }) {
  // An older API doesn't send it, and would drop what's written.
  const stay = trip.stay as Trip['stay'] | undefined;
  if (!stay) return null;
  const { place, checkIn, checkOut, note } = stay;
  const links = meetupLinks(place ?? undefined);
  return (
    <Section
      title={he.stay.title}
      icon="pin"
      set={hasStay(stay)}
      hint={he.stay.empty}
      addLabel={he.stay.addLabel}
      editLabel={he.stay.editLabel}
      organizer={organizer}
      sheet="stay"
      tripId={trip.id}
      id="trip-stay"
    >
      {place && (
        <Text
          selectable
          style={[styles.text, startsLtr(shownPlace(place)) && styles.ltr]}
          {...testId('trip-stay-place')}
        >
          {shownPlace(place)}
        </Text>
      )}
      {(checkIn || checkOut) && (
        <View {...testId('trip-stay-hours')}>
          {checkIn && (
            <Text style={styles.title}>{he.stay.checkIn(checkIn, formatShort(trip.startsOn))}</Text>
          )}
          {checkOut && (
            <Text style={styles.title}>{he.stay.checkOut(checkOut, formatShort(trip.endsOn))}</Text>
          )}
        </View>
      )}
      {links && <PlaceButtons links={links} id="trip-stay" />}
      {note && <Note text={note} />}
    </Section>
  );
}

/** Puts the trip in Google Calendar: opens a new event there, filled in. Not once it's over. */
export function CalendarButton({ trip }: { trip: Trip }) {
  if (useToday() > trip.endsOn) return null;
  return (
    <PillButton
      label={he.calendar.add}
      accessibilityLabel={he.calendar.addLabel}
      variant="pill"
      wide
      icon={<Icon name="calendar" size={18} color={colors.primaryStrong} />}
      {...testId('trip-calendar')}
      onPress={() => openLink(calendarUrl(trip, siteUrl()))}
    />
  );
}

/** The trip's photo album, to open in Google Photos. */
export function AlbumSection({ trip, organizer }: { trip: Trip; organizer: boolean }) {
  const { albumUrl } = trip;
  return (
    <Section
      title={he.links.albumLabel}
      icon="image"
      set={albumUrl !== undefined}
      hint={he.links.albumEmpty}
      addLabel={he.links.addAlbum}
      editLabel={he.links.editAlbum}
      organizer={organizer}
      sheet="album"
      tripId={trip.id}
      id="trip-album"
    >
      {albumUrl && (
        <PillButton
          label={he.links.album}
          variant="pill"
          icon={<Icon name="image" size={18} color={colors.primaryStrong} />}
          {...testId('trip-album-open')}
          onPress={() => openLink(albumUrl)}
        />
      )}
    </Section>
  );
}

/**
 * Where and when the group meets, at the top of the trip, with the way there one tap away. The row
 * opens the ניהול tab (`onOpen`). With no place, only an organizer is asked to add one. Not shown
 * once the trip is over.
 */
export function MeetupRow({
  trip,
  organizer,
  onOpen,
  showHour,
  bare = false,
}: {
  trip: Trip;
  organizer: boolean;
  onOpen: () => void;
  /** Before the trip and on its first day; later the hour is over. */
  showHour: boolean;
  /** Inside the today or the plan card: no surface or margin of its own. */
  bare?: boolean;
}) {
  const target = meetupTarget(trip.meetupText, trip.meetupPoint);
  const hour = (showHour && trip.meetupTime) || undefined;
  if (!target && !hour) {
    if (!organizer) return null;
    return (
      <PillButton
        label={he.links.addMeetup}
        variant="pill"
        icon={<Icon name="plus" size={16} color={colors.primaryStrong} />}
        {...testId('trip-bar-add-meetup')}
        onPress={() => openMeetup(trip.id)}
        style={styles.addMeetup}
      />
    );
  }
  const name = target && shownPlace(trip.meetupText);
  return (
    <PlaceRow
      id="trip-bar-meetup"
      day={hour && formatShort(trip.startsOn)}
      bare={bare}
      caption={name ? he.links.meetup : he.links.meetupTime}
      hour={hour}
      name={name}
      label={he.links.meetupRowLabel(name, hour)}
      onOpen={onOpen}
    >
      {target ? (
        <MapButton
          target={target}
          id="trip-bar"
          wazeLabel={he.links.navigateWaze}
          mapLabel={he.links.openOnMap}
        />
      ) : (
        organizer && (
          <PillButton
            label={he.links.addPlace}
            variant="pill"
            {...testId('trip-bar-add-place')}
            onPress={() => openMeetup(trip.id)}
          />
        )
      )}
    </PlaceRow>
  );
}

/** Where the group sleeps, on the today or the plan card, with the hour that matters that day. */
export function StayRow({
  place,
  hour,
  onOpen,
}: {
  place: string;
  hour?: StayHour;
  onOpen: () => void;
}) {
  const target = meetupTarget(place);
  const name = shownPlace(place);
  return (
    <PlaceRow
      id="stay-bar"
      bare
      caption={he.stay.row}
      before={hour && he.stay.rowHour[hour.kind]}
      hour={hour?.time}
      name={name}
      label={he.stay.rowLabel(name, hour)}
      onOpen={onOpen}
    >
      {target && (
        <MapButton
          target={target}
          id="stay-bar"
          wazeLabel={he.stay.navigateWaze}
          mapLabel={he.stay.openOnMap}
        />
      )}
    </PlaceRow>
  );
}

/** Straight to the map from a row: Waze, or the map its link is of. */
function MapButton({
  target,
  id,
  wazeLabel,
  mapLabel,
}: {
  target: NonNullable<ReturnType<typeof meetupTarget>>;
  /** testID prefix: `${id}-waze` or `${id}-map`. */
  id: string;
  wazeLabel: string;
  mapLabel: string;
}) {
  const waze = target.app === 'waze';
  return (
    <PillButton
      label={waze ? he.links.wazeShort : he.links.mapShort}
      accessibilityLabel={waze ? wazeLabel : mapLabel}
      variant="text"
      style={styles.mapButton}
      {...testId(waze ? `${id}-waze` : `${id}-map`)}
      onPress={() => openLink(target.url)}
    />
  );
}

/** A place with its hour above it, and `children` at its end. */
function PlaceRow({
  id,
  bare,
  day,
  caption,
  before,
  hour,
  name,
  label,
  onOpen,
  children,
}: {
  id: string;
  bare: boolean;
  /** With it, when leads and where is under it: "שישי, 8.1 ב־09:30". */
  day?: string;
  caption: string;
  /** Says what the hour is of, before it. */
  before?: string;
  hour?: string;
  /** Without one, the hour takes its line. */
  name?: string;
  label: string;
  onOpen: () => void;
  children: ReactNode;
}) {
  // In a card it goes with the other rows' icons, so their texts stay in one line.
  const pin = !(useWindowDimensions().width < 360 && bare);
  return (
    // Two targets side by side: one inside the other can't be reached by screen readers.
    <View style={[styles.meetup, !bare && styles.alone]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        {...testId(id)}
        onPress={onOpen}
        style={({ pressed }) => [styles.place, pressed && styles.pressed]}
      >
        {pin && <Icon name="pin" color={colors.inkMuted} />}
        <View style={styles.placeTexts}>
          {day ? (
            <>
              <Text style={styles.placeText}>
                {day} {he.links.at}
                <Text {...testId(`${id}-time`)}>{hour}</Text>
              </Text>
              <Text style={[styles.text, !!name && startsLtr(name) && styles.ltr]}>
                {name ?? caption}
              </Text>
            </>
          ) : (
            <>
              {/* The hour is above the place, so a long name can't push it off. */}
              <Text style={styles.text}>
                {caption}
                {name && hour && (
                  <>
                    {before ? ` · ${before} ` : ' · '}
                    <Text style={styles.placeText} {...testId(`${id}-time`)}>
                      {hour}
                    </Text>
                  </>
                )}
              </Text>
              {name ? (
                <Text style={[styles.placeText, startsLtr(name) && styles.ltr]} numberOfLines={2}>
                  {name}
                </Text>
              ) : (
                <Text style={styles.placeText} {...testId(`${id}-time`)}>
                  {hour}
                </Text>
              )}
            </>
          )}
        </View>
      </Pressable>
      {children}
    </View>
  );
}

/** The album on the trip's cover, once set: a small violet pill in a full-size target. */
export function AlbumPill({ trip }: { trip: Trip }) {
  const { albumUrl } = trip;
  if (!albumUrl) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={he.links.album}
      {...testId('trip-bar-album')}
      onPress={() => openLink(albumUrl)}
      style={({ pressed }) => [styles.albumTarget, pressed && styles.pressed]}
    >
      <View style={styles.albumPill}>
        <Icon name="image" size={16} color={colors.primaryStrong} />
        <Text style={styles.albumText}>{he.links.albumShort}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Its word ends where the rows do.
  mapButton: { paddingHorizontal: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  texts: { flex: 1, gap: 2 },
  title: { ...type.row, color: colors.ink },
  text: { ...type.caption, color: colors.inkMuted },
  note: { ...type.body, color: colors.ink, writingDirection: 'rtl' },
  noteLink: { color: colors.primaryStrong, textDecorationLine: 'underline' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  grow: { flexGrow: 1 },
  addMeetup: { alignSelf: 'flex-start', marginTop: space[1] },
  section: { gap: space[3], paddingVertical: space[2] },
  meetup: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 58 },
  // Not inside the today or the plan card, which already keep to the rows' edge.
  alone: { paddingHorizontal: space[2] },
  place: {
    flex: 1,
    minWidth: 0,
    minHeight: size.buttonSm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  placeTexts: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  placeText: { ...type.row, color: colors.ink, writingDirection: 'rtl' },
  // Not aligned right: the browser would then push the "…" out of the box.
  ltr: { writingDirection: 'ltr' },
  albumTarget: { minHeight: size.buttonSm, justifyContent: 'center' },
  albumPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: 28,
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
  },
  albumText: { ...type.action, color: colors.primaryStrong },
  pressed: { opacity: 0.75 },
});
