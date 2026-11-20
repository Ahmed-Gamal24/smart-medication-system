import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'today'
  | 'pill'
  | 'person'
  | 'people'
  | 'file'
  | 'bell'
  | 'settings'
  | 'plus'
  | 'next'
  | 'back'
  | 'check'
  | 'clock'
  | 'help'
  | 'box'
  | 'shield'
  | 'search'
  | 'qr'
  | 'share'
  | 'more'
  | 'pin'
  | 'map'
  | 'phone';
const paths: Partial<Record<IconName, string>> = {
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  map: 'm3 5 6-3 6 3 6-3v17l-6 3-6-3-6 3Zm6-3v17m6-14v17',
  phone: 'M5 3h4l2 5-3 2a13 13 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C9 21 3 15 3 5a2 2 0 0 1 2-2Z',
  qr: 'M3 3h6v6H3Zm12 0h6v6h-6ZM3 15h6v6H3Zm12 0h2v2h-2Zm4 0h2v6h-6v-2',
  share: 'M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7',
  more: 'M12 4h.01M12 12h.01M12 20h.01',
  today: 'M7 3v4m10-4v4M4 10h16M8 14h3m-3 4h7',
  pill: 'm9 15 6-6M5 19a5 5 0 0 1 0-7l7-7a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7 0Z',
  person: 'M5 21v-2a7 7 0 0 1 14 0v2',
  people: 'M2 21v-2a6 6 0 0 1 12 0v2m3-8a5 5 0 0 1 5 5v3M17 3a4 4 0 0 1 0 8',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 13h8m-8 4h5',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
  settings: 'M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2 2m8.8 8.8 2 2m-12.8 0 2-2m8.8-8.8 2-2',
  plus: 'M12 5v14M5 12h14',
  next: 'm9 5 7 7-7 7',
  back: 'm15 5-7 7 7 7',
  check: 'm5 12 4 4L19 6',
  clock: 'M12 6v6l4 2',
  help: 'M9.2 8a3 3 0 0 1 5.8 1c0 2-3 2-3 4m0 4h.01',
  box: 'm3 7 9 5 9-5M12 12v10M3 7v10l9 5 9-5V7l-9-5Z',
  shield: 'm12 2 9 4v6c0 6-9 10-9 10S3 18 3 12V6Zm-4 10 3 3 5-6',
  search: 'm16 16 5 5',
};
export function Icon({
  name,
  size = 24,
  color = '#0b6354',
  rtl = false,
}: {
  name: IconName;
  size?: number;
  color?: string;
  rtl?: boolean;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={
        rtl && (name === 'next' || name === 'back') ? { transform: [{ scaleX: -1 }] } : undefined
      }
      accessible={false}
    >
      {name === 'today' && <Rect x={3} y={5} width={18} height={17} rx={3} />}
      {(name === 'person' || name === 'people') && (
        <Circle cx={name === 'people' ? 8 : 12} cy={7} r={4} />
      )}
      {['clock', 'help'].includes(name) && <Circle cx={12} cy={12} r={10} />}
      {name === 'settings' && <Circle cx={12} cy={12} r={5} />}
      {name === 'search' && <Circle cx={10} cy={10} r={7} />}
      {name === 'more' ? (
        <>
          <Circle cx={12} cy={4} r={1} />
          <Circle cx={12} cy={12} r={1} />
          <Circle cx={12} cy={20} r={1} />
        </>
      ) : (
        <Path d={paths[name]} />
      )}
    </Svg>
  );
}
