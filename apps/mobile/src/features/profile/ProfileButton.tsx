import { StyleSheet } from 'react-native';

import { Tap } from '@/components/Tap';
import { Avatar } from '@/components/Avatar';
import { initial } from '@/features/trip/derive';
import { he } from '@/i18n/he';
import { open } from '@/lib/open';
import { testId } from '@/lib/testId';
import { useProfile } from '@/state/profile';
import { useMe } from '@/state/store';
import { size } from '@/theme';

/** The header avatar: the user's photo, or initial in their color; opens the profile. */
export function ProfileButton() {
  const me = useMe();
  const profile = useProfile().data;
  return (
    <Tap
      label={he.profile.open}
      {...testId('home-profile')}
      onPress={() => open('/profile')}
      style={(state) => [styles.button, (state.hovered || state.pressed) && styles.hover]}
    >
      <Avatar
        person={{
          initial: initial(profile?.displayName ?? me.name),
          photo: profile?.avatarUrl ?? undefined,
        }}
        color={profile?.avatarColor}
        size={size.avatar}
        ring={false}
      />
    </Tap>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 999, borderWidth: 2, borderColor: 'transparent' },
  hover: { opacity: 0.8 },
});
