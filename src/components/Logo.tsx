import Svg, { Circle, Path } from 'react-native-svg';

// Luno hold-jel (az asztali app arculatából)
export const MOON_PATH = 'M52 9C34 18 29 36 36 49C39 55 44 56 47 52C51 47 58 49 58 56C58 63 63 67 70 66C77 65 82 61 90 60C85 78 69 91 50 91C27 91 9 73 9 50C9 28 28 10 52 9Z';

export function Moon({ size = 28, color = '#fff' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path fill={color} stroke={color} strokeWidth={5} strokeLinejoin="round" d={MOON_PATH} />
      <Circle cx={68} cy={36} r={11} fill={color} />
    </Svg>
  );
}
