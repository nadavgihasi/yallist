import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { he } from '@/i18n/he';
import { open } from '@/lib/open';
import { canSharePicture } from '@/lib/sharePicture';
import { testId } from '@/lib/testId';
import { colors } from '@/theme';

/** Opens the trip's picture for a story. Nothing on a build that can't share one. */
export function PictureButton({
  tripId,
  id,
  variant = 'text',
  wide = false,
}: {
  tripId: string;
  id: string;
  variant?: 'text' | 'pill';
  wide?: boolean;
}) {
  if (!canSharePicture) return null;
  const color = colors.primaryStrong;
  return (
    <PillButton
      label={he.picture.title}
      variant={variant}
      wide={wide}
      style={!wide && { alignSelf: 'flex-start' }}
      icon={<Icon name="image" size={18} color={color} />}
      {...testId(id)}
      onPress={() => open({ pathname: '/trips/[tripId]/picture', params: { tripId } })}
    />
  );
}
