export type HomeModule = {
  id: string; title: string; skill_name: string; is_locked: boolean; is_complete: boolean;
  completed_items: number; total_items: number; availability?: { available: boolean };
};

export function homeLearning(modules: HomeModule[] | undefined, status: 'loading' | 'ready' | 'error') {
  if (status === 'loading') return { module: null, title: 'Loading your modules...', detail: 'Checking your assigned learning material.' };
  if (status === 'error') return { module: null, title: 'Modules unavailable', detail: 'Connect and try again to check your progress.' };
  const next = modules?.find(module => !module.is_locked && module.availability?.available !== false && !module.is_complete && module.total_items > 0);
  if (next) return { module: next, title: next.title, detail: next.completed_items > 0
    ? `In Progress · ${next.completed_items}/${next.total_items} items` : 'Start Module' };
  if (modules?.some(module => !module.is_complete)) return { module: null, title: 'No module available yet', detail: 'Check Library for release dates and access requirements.' };
  if (!modules?.length) return { module: null, title: 'No modules assigned yet', detail: 'Your teacher’s published modules will appear here.' };
  return { module: null, title: 'All caught up!', detail: 'You have completed your assigned modules. Check Library to review them.' };
}
