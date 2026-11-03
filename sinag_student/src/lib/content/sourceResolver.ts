export type Source = { kind: 'remediation' | 'teacher' | 'core_pool'; questId: string };
export function resolveSource(context: { owner: string; currentOwner: string; released: boolean; available: boolean; remediation?: Source; teacher?: Source; core?: Source; coreRevoked?: boolean }): Source | null {
  if (!context.owner || context.owner !== context.currentOwner || !context.released || !context.available) return null;
  return context.remediation ?? context.teacher ?? (context.coreRevoked ? null : context.core) ?? null;
}
