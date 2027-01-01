import { formatShekel } from '@yallist/domain';
import { useState } from 'react';
import { type StyleProp, Text, type TextStyle, useWindowDimensions, View } from 'react-native';

import { amountSize } from './amountSize';

/**
 * A big amount that stays whole on one line: it shrinks when the space it has is too narrow.
 * `adjustsFontSizeToFit` would do this natively but does nothing on web.
 */
export function FitAmount({
  agorot,
  fontSize,
  style,
}: {
  agorot: number;
  /** The size when there is room for it. */
  fontSize: number;
  style: StyleProp<TextStyle>;
}) {
  const [width, setWidth] = useState<number>();
  // Android enlarges text by the person's font setting, but not the space around it.
  const { fontScale } = useWindowDimensions();
  const text = formatShekel(agorot);
  const size = width === undefined ? fontSize : amountSize(text, width / fontScale, fontSize);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Text
        style={[
          style,
          size < fontSize && { fontSize: size, lineHeight: Math.round(size * 1.15) },
          // Not seen until its size is known, so it doesn't jump.
          width === undefined && { opacity: 0 },
        ]}
        numberOfLines={1}
      >
        {text}
      </Text>
    </View>
  );
}
