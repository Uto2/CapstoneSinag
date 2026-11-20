/** Presentation only: retain the full curriculum title in stored content. */
export function topicTitle(title?: string | null) {
  if (!title) return 'Topic';
  return title.replace(/^(?:Term|Trimester)\s+\d+\s+Module\s+\d+\s*:\s*/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/** Remove catalog numbering without discarding mathematical qualifiers. */
export function lessonTitle(title: string): string {
  return title.replace(/^(?:Term|Trimester)\s+\d+\s+Module\s+\d+[A-Za-z]?\s*:\s*/i, '').trim();
}
