export type WorkspaceTab = 'roster' | 'curriculum' | 'quests' | 'analytics';

// Treat route parameters as untrusted; entry points must open their intended tab.
export function workspaceTab(value: unknown): WorkspaceTab {
  return value === 'curriculum' || value === 'quests' || value === 'analytics' ? value : 'roster';
}
