import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
export type CoreFile = { schema: 'sinag.core-pool.v1'; release: number; topics: { quest_id: string; skill_id: string; steps: any[] }[] };
// Files are public content, never user progress. Ownership remains in the run/outbox.
export class CorePoolCache {
  private cache = new Map<string, CoreFile>();
  constructor(private read: (asset: string) => Promise<string>) {}
  async load(asset: string, expectedHash: string, release: number): Promise<CoreFile> {
    const key = `${asset}:${expectedHash}:${release}`;
    const hit = this.cache.get(key);
    if (hit) { this.cache.delete(key); this.cache.set(key, hit); return structuredClone(hit); }
    const raw = await this.read(asset);
    if (raw.length > 4_000_000 || bytesToHex(sha256(utf8ToBytes(raw))) !== expectedHash) throw new Error('Connect to refresh content.');
    const data = JSON.parse(raw) as CoreFile;
    if (data.schema !== 'sinag.core-pool.v1' || data.release !== release || !Array.isArray(data.topics)) throw new Error('Invalid Core Pool file.');
    this.cache.set(key, data);
    while (this.cache.size > 2) this.cache.delete(this.cache.keys().next().value!);
    return structuredClone(data);
  }
  clear() { this.cache.clear(); }
}
