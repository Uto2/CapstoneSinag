/** Presentation only: retain the full curriculum title in stored content. */
export function topicTitle(title?: string | null) {
  if (!title) return 'Topic';
  return title.replace(/^(?:Term|Trimester)\s+\d+\s+Module\s+\d+\s*:\s*/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '').trim();
}
