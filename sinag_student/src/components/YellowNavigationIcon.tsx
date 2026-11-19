import { Image, View } from 'react-native';

const artwork = require('../../assets/images/nav-icons-yellow-cream.png');
const columns = { library: 0, ranks: 1, home: 2, skills: 2, profile: 3, shop: 4 } as const;
export type YellowNavigationName = keyof typeof columns;
const sheet = Image.resolveAssetSource(artwork);

// Clip the transparent sheet at runtime, keeping all five assets at the same scale.
export default function YellowNavigationIcon({ name }: { name: YellowNavigationName }) {
  if (!sheet?.width || !sheet.height) return null;
  const cellWidth = sheet.width / 5;
  const size = 38;
  const scale = size / cellWidth;
  return <View pointerEvents="none" accessible={false} style={{ width: size, height: size * 35 / 42, overflow: 'hidden' }}>
    <Image source={artwork} accessible={false} resizeMode="stretch" style={{
      position: 'absolute', width: sheet.width * scale, height: sheet.height * scale,
      left: -columns[name] * size, top: -sheet.height * 0.265 * scale,
    }} />
  </View>;
}
