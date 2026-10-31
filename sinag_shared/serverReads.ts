import type { QueryClient } from '@tanstack/react-query';

export type ReadResult<T = any> = { data: T; status?: number; offlineCache?: boolean };
export type ReadOptions = { force?: boolean; staleTime?: number; params?: Record<string, unknown> };
type Transport = <T>(url: string, config: { signal: AbortSignal; params?: Record<string, unknown> }) => Promise<ReadResult<T>>;

/** Memory-only server reads. Durable downloads and submission replay stay separate. */
export class SessionReads {
  private scope: string | null = null;
  private generation = 0;

  constructor(private client: QueryClient, private currentScope: () => string | null,
    private logTimings = false, private cacheEnabled = true) {}

  private syncScope() {
    const next = this.currentScope();
    if (this.scope !== next) { this.clear(); this.scope = next; }
    return next;
  }

  clear() {
    this.generation += 1;
    void this.client.cancelQueries();
    this.client.clear();
  }

  invalidate() {
    this.generation += 1;
    void this.client.cancelQueries();
    void this.client.invalidateQueries({ refetchType: 'none' });
  }

  peek<T>(url: string, options: ReadOptions = {}): ReadResult<T> | undefined {
    const scope = this.syncScope();
    return scope && this.cacheEnabled ? this.client.getQueryData([scope, url, options.params ?? null]) : undefined;
  }

  async get<T>(transport: Transport, url: string, options: ReadOptions = {}, attempt = 0): Promise<ReadResult<T>> {
    const scope = this.syncScope();
    if (!scope) throw new Error('Sign in before loading protected content.');
    const generation = this.generation;
    const queryKey = [scope, url, options.params ?? null];
    const started = Date.now();
    const prior = this.client.getQueryState(queryKey);
    if (options.force) await this.client.invalidateQueries({ queryKey, exact: true, refetchType: 'none' });
    try {
      const response = await this.client.fetchQuery({
        queryKey, staleTime: this.cacheEnabled ? options.staleTime ?? 30000 : 0, retry: false, gcTime: 5 * 60 * 1000,
        queryFn: async ({ signal }) => {
          const result = await transport<T>(url, { signal, params: options.params });
          if (this.currentScope() !== scope || this.generation !== generation) throw new Error('Session or data changed.');
          // Do not retain Axios configs/Authorization headers in the read cache.
          return { data: result.data, status: result.status, offlineCache: result.offlineCache };
        },
      });
      if (this.currentScope() !== scope || this.generation !== generation) throw new Error('Session or data changed.');
      if (response.offlineCache) void this.client.invalidateQueries({ queryKey, exact: true, refetchType: 'none' });
      if (this.logTimings) {
        const route = url.split('?')[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id');
        console.info('[SINAG performance]', { route, elapsed_ms: Date.now() - started,
          source: prior?.dataUpdatedAt === this.client.getQueryState(queryKey)?.dataUpdatedAt ? 'memory' : 'request' });
      }
      return response;
    } catch (error: any) {
      // A confirmed mutation may supersede a concurrent read. Repeat that GET
      // once; never repeat work after an account/session change.
      if (this.currentScope() === scope && this.generation !== generation && attempt < 1) {
        return this.get<T>(transport, url, { ...options, force: true }, attempt + 1);
      }
      if (this.currentScope() === scope && this.generation === generation && [401, 403, 404].includes(error.response?.status)) {
        this.clear();
      }
      throw error;
    }
  }
}
