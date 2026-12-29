import { router } from 'expo-router';

import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { he } from '@/i18n/he';
import { canSharePicture } from '@/lib/sharePicture';
import { testId } from '@/lib/testId';
import { colors } from '@/theme';

/** Opens the trip's picture for a story. Nothing on a build that can't share one. */
export function PictureButton({
  tripId,
  id,
  variant = 'quiet',
  wide = false,
}: {
  tripId: string;
  id: string;
  variant?: 'quiet' | 'soft';
  wide?: boolean;
}) {
  if (!canSharePicture) return null;
  const color = variant === 'soft' ? colors.primaryStrong : colors.ink;
  return (
    <PillButton
      label={he.picture.title}
      variant={variant}
      size={wide ? 'md' : 'sm'}
      wide={wide}
      style={!wide && { alignSelf: 'flex-start' }}
      icon={<Icon name="image" size={18} color={color} />}
      {...testId(id)}
      onPress={() => router.push({ pathname: '/trips/[tripId]/picture', params: { tripId } })}
    />
  );
}
