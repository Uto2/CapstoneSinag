import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { CorePoolCache } from './corePool';
const assets: Record<string, number> = {
  g7_t1: require('../../../assets/core_pool/g7_t1.sinagpack'),
};
export const corePoolFiles = new CorePoolCache(async name => {
  if (!(name in assets)) throw new Error('This topic is not bundled. Connect to download teacher content.');
  const asset = await Asset.fromModule(assets[name]).downloadAsync();
  if (!asset.localUri) throw new Error('Core Pool asset is unavailable.');
  return new File(asset.localUri).text();
});
