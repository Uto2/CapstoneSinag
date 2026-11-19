import { latexToReadable } from './latexToReadable';

/** Preserve distinct mathematical directions, but never repeat the main question. */
export function distinctInstruction(problem?: string, instruction?: string): string {
  const text = latexToReadable(instruction || '').trim();
  const normalize = (value: string) => latexToReadable(value).normalize('NFKC')
    .toLowerCase().replace(/\s+/g, '').replace(/[?.!]+$/g, '');
  if (!text || normalize(text) === normalize(problem || '')) return '';
  if (/^(?:what is the answer|choose (?:the|a) correct answer|select (?:the|a) correct (?:answer|option)|answer the question)[.!?]*$/i.test(text)) return '';
  return text;
}
