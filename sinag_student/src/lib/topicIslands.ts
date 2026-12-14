import { Image } from 'react-native';

// Uses all 30 unique island assets supplied in assets/images/island.
export const TOPIC_ISLANDS = [
  require('../../assets/images/island/Balooon.png'),
  require('../../assets/images/island/02_magic_academy.png'),
  require('../../assets/images/island/03_steampunk_foundry.png'),
  require('../../assets/images/island/04_ancient_ruins.png'),
  require('../../assets/images/island/06_mushroom_village.png'),
  require('../../assets/images/island/07_crystal_cave.png'),
  require('../../assets/images/island/08_volcano_forge.png'),
  require('../../assets/images/island/09_candy_wonderland.png'),
  require('../../assets/images/island/11_skull_cave.png'),
  require('../../assets/images/island/Gemini_Generated_Image_pgvei6pgvei6pgve__2_-removebg-preview.png'),
  require('../../assets/images/island/14_clockwork_outpost.png'),
  require('../../assets/images/island/15_funfair_carnival.png'),
  require('../../assets/images/island/Coral.png'),
  require('../../assets/images/island/17_western_outpost.png'),
  require('../../assets/images/island/19_dragons_lair.png'),
  require('../../assets/images/island/Gemini_Generated_Image_pgvei6pgvei6pgve__1_-removebg-preview.png'),
  require('../../assets/images/island/Library-removebg-preview.png'),
  require('../../assets/images/island/Treehouse-removebg-preview.png'),
  require('../../assets/images/island/Hive.png'),
  require('../../assets/images/island/MusicalValley-removebg-preview.png'),
  require('../../assets/images/island/CoastalLightHouse-removebg-preview.png'),
  require('../../assets/images/island/Cheese.jpg'),
  require('../../assets/images/island/Panda.png'),
  require('../../assets/images/island/Pyramid-removebg-preview.png'),
  require('../../assets/images/island/13_medieval_fortress.png'),
  require('../../assets/images/island/18_jungle_swamp.png'),
  require('../../assets/images/island/05_wizards_tower.png'),
  require('../../assets/images/island/10_toy_brick_castle.png'),
  require('../../assets/images/island/29_chessboard_keep.png'),
  require('../../assets/images/island/30_teapot_cottage.png'),
];

const prefetchedUris = new Set<string>();

export async function prefetchIslandAssets(indices: number[]): Promise<void> {
  if (typeof Image.resolveAssetSource !== 'function' || typeof Image.prefetch !== 'function') return;
  const tasks: Promise<unknown>[] = [];
  for (const rawIndex of indices) {
    const asset = TOPIC_ISLANDS[((rawIndex % TOPIC_ISLANDS.length) + TOPIC_ISLANDS.length) % TOPIC_ISLANDS.length];
    const resolved = Image.resolveAssetSource(asset);
    const uri = resolved?.uri;
    if (!uri || prefetchedUris.has(uri)) continue;
    prefetchedUris.add(uri);
    tasks.push(Image.prefetch(uri).catch(() => { prefetchedUris.delete(uri); }));
  }
  if (tasks.length) {
    await Promise.allSettled(tasks);
  }
}
