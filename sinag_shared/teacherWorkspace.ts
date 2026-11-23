export type WorkspaceTab = 'roster' | 'curriculum' | 'quests' | 'homework' | 'analytics';

// Treat route parameters as untrusted; entry points must open their intended tab.
export function workspaceTab(value: unknown): WorkspaceTab {
  return value === 'curriculum' || value === 'quests' || value === 'homework' || value === 'analytics' ? value : 'roster';
}
