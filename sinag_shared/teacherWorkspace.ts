export type WorkspaceTab = 'roster' | 'curriculum' | 'quests' | 'quizzes' | 'analytics';

// Treat route parameters as untrusted; entry points must open their intended tab.
export function workspaceTab(value: unknown): WorkspaceTab {
  return value === 'curriculum' || value === 'quests' || value === 'quizzes' || value === 'analytics'
    ? value
    : 'roster';
}
