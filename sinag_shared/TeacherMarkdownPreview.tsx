import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { latexToReadable } from './latexToReadable';
import SinagDiagram from './TeacherDiagram';

/**
 * Formats DRF / Axios error payloads into clean, human-readable teacher messages
 * instead of raw JSON strings.
 */
export function formatTeacherError(error: any, fallback = 'Something went wrong. Please try again.'): string {
  const data = error?.response?.data;
  if (!data) {
    if (error?.code === 'ECONNABORTED' || /timeout of \d+ms exceeded/i.test(String(error?.message || ''))) {
      return 'The AI request timed out while waiting for the server. Refresh to check if your draft finished saving, or try again.';
    }
    return error?.message || fallback;
  }
  if (typeof data === 'string') return data.length < 300 ? data : fallback;
  if (typeof data.error === 'string') return data.error;
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data)) {
    const joined = data.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join(' ');
    return joined || fallback;
  }
  if (typeof data === 'object') {
    const parts: string[] = [];
    for (const [key, val] of Object.entries(data)) {
      const msg = Array.isArray(val) ? val.join(', ') : typeof val === 'string' ? val : JSON.stringify(val);
      parts.push(key === 'non_field_errors' ? msg : `${key}: ${msg}`);
    }
    if (parts.length > 0) return parts.join(' · ');
  }
  return fallback;
}

/**
 * Renders inline Markdown spans (**bold**, *italic*, `code`, and $latex$) into React Native <Text> nodes.
 */
function renderInline(raw: string, baseKey: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\$[^$\n]+\$|`[^`\n]+`|\*[^*\n]+\*)/g;
  const parts = raw.split(tokenRegex);
  return parts.filter(Boolean).map((part, idx) => {
    const key = `${baseKey}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <Text key={key} style={styles.bold}>
          {renderInline(part.slice(2, -2), key)}
        </Text>
      );
    }
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      return (
        <Text key={key} style={styles.inlineMath}>
          {latexToReadable(part.slice(1, -1))}
        </Text>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <Text key={key} style={styles.inlineCode}>
          {part.slice(1, -1)}
        </Text>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <Text key={key} style={styles.italic}>
          {part.slice(1, -1)}
        </Text>
      );
    }
    return <Text key={key}>{part}</Text>;
  });
}

type Block =
  | { kind: 'heading'; level: 1 | 2 | 3 | 4; text: string }
  | { kind: 'hr' }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'math'; expr: string }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'list'; ordered: boolean; items: { marker: string; text: string }[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'paragraph'; text: string };

function parseMarkdownBlocks(content: string): Block[] {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code / SVG block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ kind: 'code', lang, code: buf.join('\n').trim() });
      continue;
    }

    // Block math $$ ... $$
    if (trimmed.startsWith('$$')) {
      if (trimmed.endsWith('$$') && trimmed.length > 4) {
        blocks.push({ kind: 'math', expr: trimmed.slice(2, -2).trim() });
        i++;
        continue;
      }
      const buf: string[] = [trimmed.slice(2)];
      i++;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) {
        buf.push(lines[i].trim().slice(0, -2));
        i++;
      }
      blocks.push({ kind: 'math', expr: buf.join(' ').trim() });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      i++;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        kind: 'heading',
        level: Math.min(4, headingMatch[1].length) as 1 | 2 | 3 | 4,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseCells(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(parseCells(lines[i]));
        i++;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        const cleaned = lines[i].trim().replace(/^>\s?/, '').replace(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i, '');
        if (cleaned) quoteLines.push(cleaned);
        i++;
      }
      blocks.push({ kind: 'quote', lines: quoteLines });
      continue;
    }

    // Bullet or numbered list
    const bulletMatch = trimmed.match(/^([-*•])\s+(.+)$/);
    const orderedMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
    if (bulletMatch || orderedMatch) {
      const ordered = Boolean(orderedMatch);
      const items: { marker: string; text: string }[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const bm = cur.match(/^([-*•])\s+(.+)$/);
        const om = cur.match(/^(\d+)\.\s+(.+)$/);
        if (ordered && om) {
          items.push({ marker: `${om[1]}.`, text: om[2] });
          i++;
        } else if (!ordered && bm) {
          items.push({ marker: '•', text: bm[2] });
          i++;
        } else {
          break;
        }
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const para: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const nxt = lines[i].trim();
      if (
        !nxt ||
        nxt.startsWith('#') ||
        nxt.startsWith('```') ||
        nxt.startsWith('$$') ||
        nxt.startsWith('>') ||
        /^([-*•]|\d+\.)\s+/.test(nxt) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(nxt)
      ) {
        break;
      }
      para.push(nxt);
      i++;
    }
    blocks.push({ kind: 'paragraph', text: para.join(' ') });
  }

  return blocks;
}

export default function TeacherMarkdownPreview({ content }: { content: string }) {
  if (!content || !content.trim()) {
    return (
      <View style={styles.emptyWrap}>
        <Text style={styles.emptyText}>No lesson content to preview yet.</Text>
      </View>
    );
  }

  const blocks = parseMarkdownBlocks(content);

  return (
    <View style={styles.container}>
      {blocks.map((block, index) => {
        const key = `md-${index}`;
        switch (block.kind) {
          case 'heading': {
            const hStyle =
              block.level === 1
                ? styles.h1
                : block.level === 2
                  ? styles.h2
                  : block.level === 3
                    ? styles.h3
                    : styles.h4;
            return (
              <Text key={key} style={hStyle}>
                {renderInline(block.text, key)}
              </Text>
            );
          }
          case 'hr':
            return <View key={key} style={styles.hr} />;
          case 'code':
            if (block.lang === 'svg' && block.code.includes('<svg')) {
              return <SinagDiagram key={key} type="svg" data={block.code} altText="Lesson diagram" />;
            }
            return (
              <View key={key} style={styles.codeBlock}>
                <Text style={styles.codeText}>{block.code}</Text>
              </View>
            );
          case 'math':
            return (
              <View key={key} style={styles.mathBlock}>
                <Text style={styles.mathBlockText}>{latexToReadable(block.expr)}</Text>
              </View>
            );
          case 'quote':
            return (
              <View key={key} style={styles.quoteBlock}>
                {block.lines.map((line, qIdx) => (
                  <Text key={`${key}-q-${qIdx}`} style={styles.quoteText}>
                    {renderInline(line, `${key}-q-${qIdx}`)}
                  </Text>
                ))}
              </View>
            );
          case 'list':
            return (
              <View key={key} style={styles.listBlock}>
                {block.items.map((item, lIdx) => (
                  <View key={`${key}-li-${lIdx}`} style={styles.listRow}>
                    <Text style={styles.listMarker}>{item.marker}</Text>
                    <Text style={styles.listText}>{renderInline(item.text, `${key}-li-${lIdx}`)}</Text>
                  </View>
                ))}
              </View>
            );
          case 'table':
            return (
              <View key={key} style={styles.tableWrap}>
                <View style={[styles.tableRow, styles.tableHeaderRow]}>
                  {block.headers.map((h, hIdx) => (
                    <Text key={`${key}-th-${hIdx}`} style={[styles.tableCell, styles.tableHeaderCell]}>
                      {renderInline(h, `${key}-th-${hIdx}`)}
                    </Text>
                  ))}
                </View>
                {block.rows.map((row, rIdx) => (
                  <View key={`${key}-tr-${rIdx}`} style={styles.tableRow}>
                    {row.map((cell, cIdx) => (
                      <Text key={`${key}-td-${rIdx}-${cIdx}`} style={styles.tableCell}>
                        {renderInline(cell, `${key}-td-${rIdx}-${cIdx}`)}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            );
          case 'paragraph':
          default:
            return (
              <Text key={key} style={styles.paragraph}>
                {renderInline(block.text, key)}
              </Text>
            );
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  emptyWrap: { paddingVertical: 24, alignItems: 'center' },
  emptyText: { color: '#8A96A3', fontSize: 13, fontStyle: 'italic' },
  h1: { fontSize: 21, fontWeight: '900', color: '#152033', marginTop: 8, lineHeight: 28 },
  h2: { fontSize: 18, fontWeight: '800', color: '#172B4D', marginTop: 8, lineHeight: 25 },
  h3: { fontSize: 15, fontWeight: '800', color: '#874723', marginTop: 6, lineHeight: 22 },
  h4: { fontSize: 14, fontWeight: '800', color: '#344251', marginTop: 4, lineHeight: 20 },
  paragraph: { fontSize: 14, color: '#2D3A48', lineHeight: 22 },
  bold: { fontWeight: '800', color: '#17212B' },
  italic: { fontStyle: 'italic' },
  inlineCode: { backgroundColor: '#EEF2F7', color: '#874723', fontWeight: '700', paddingHorizontal: 4, borderRadius: 4 },
  inlineMath: { backgroundColor: '#F3F8FF', color: '#0A4B78', fontWeight: '700' },
  hr: { height: 1, backgroundColor: '#E3E9F0', marginVertical: 6 },
  codeBlock: { backgroundColor: '#1E293B', borderRadius: 12, padding: 12 },
  codeText: { color: '#F1F5F9', fontSize: 12, lineHeight: 18 },
  mathBlock: { backgroundColor: '#EFF7FF', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: '#CBE3FA', alignItems: 'center' },
  mathBlockText: { color: '#0A3A5A', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  quoteBlock: { borderLeftWidth: 4, borderLeftColor: '#874723', backgroundColor: '#FDF8F0', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, gap: 4 },
  quoteText: { fontSize: 13, color: '#4A3B2C', lineHeight: 20 },
  listBlock: { gap: 6, paddingLeft: 4 },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  listMarker: { width: 20, fontSize: 14, fontWeight: '800', color: '#874723', lineHeight: 21 },
  listText: { flex: 1, fontSize: 14, color: '#2D3A48', lineHeight: 21 },
  tableWrap: { borderWidth: 1, borderColor: '#DCE4EE', borderRadius: 10, overflow: 'hidden', marginVertical: 4 },
  tableRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#E8EEF5', backgroundColor: '#FFFFFF' },
  tableHeaderRow: { borderTopWidth: 0, backgroundColor: '#F7EDDD' },
  tableCell: { flex: 1, paddingVertical: 8, paddingHorizontal: 10, fontSize: 12, color: '#2D3A48' },
  tableHeaderCell: { fontWeight: '800', color: '#874723' },
});
