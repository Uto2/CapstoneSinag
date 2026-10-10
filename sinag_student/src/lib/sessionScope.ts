let owner: string | null = null;
let epoch = 0;
export function setSessionOwner(userId: string | null) { epoch += 1; owner = userId; }
export function sessionScope() { return { owner, epoch }; }
export function matchesSession(userId: string, sessionEpoch: number) { return owner === userId && epoch === sessionEpoch; }
export function cacheKey(userId: string, url: string) { return `@sinag:${userId}:api:${url}`; }
