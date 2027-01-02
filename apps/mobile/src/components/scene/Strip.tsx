import { memo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors } from '@/theme';

/** The strip's height, without the safe area. */
export const STRIP_H = 100;

const { sky, hill, hillDeep, tent } = colors.illustration;

/** How high the ridge stands at `x`, from the top of the strip. */
export const ridge = (x: number, width: number) => 76 + 4 * Math.sin((x / width) * 6.2 + 0.6);

function hills(width: number, height: number, at: (x: number) => number): string {
  let d = `M0 ${height}`;
  for (let x = 0; x < width + 6; x += 6) d += ` L${x} ${at(x).toFixed(1)}`;
  return `${d} L${width} ${height} Z`;
}

/**
 * The same evening on every cover: the top of a trip's other places, and of its scene once it is
 * scrolled away. `inset` is the safe area over it.
 */
export const Strip = memo(function Strip({ width, inset = 0 }: { width: number; inset?: number }) {
  const h = STRIP_H;
  const foot = ridge(34, width) + 4;
  return (
    <Svg width={width} height={h + inset} viewBox={`0 ${-inset} ${width} ${h + inset}`} aria-hidden>
      <Rect y={-inset} width={width} height={h + inset} fill={sky} />
      <Path d={hills(width, h, (x) => 62 + 7 * Math.sin((x / width) * 5 + 2.4))} fill={hill} />
      <Path d={hills(width, h, (x) => ridge(x, width))} fill={hillDeep} />
      <Path d={`M12 ${foot} L35 ${foot - 38} L58 ${foot} Z`} fill={tent} />
      <Path d={`M35 ${foot} V${foot - 26} L47 ${foot} Z`} fill={colors.scene.tentDoor} />
      <Path
        d={`M0 ${h - 3} C${width * 0.2} ${h - 9} ${width * 0.4} ${h + 1} ${width * 0.62} ${h - 4} C${width * 0.8} ${h - 8} ${width * 0.9} ${h - 2} ${width} ${h - 6} V${h + 1} H0 Z`}
        fill={colors.ground}
      />
    </Svg>
  );
});
