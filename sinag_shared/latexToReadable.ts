/**
 * latexToReadable.ts
 * Converts a subset of LaTeX math into a readable Unicode/plain-text representation.
 * Covers Grade 7-10 MATATAG math: fractions, exponents, roots, basic ops.
 * No external dependencies — works in React Native out of the box.
 */

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  'n': 'ⁿ', 'x': 'ˣ', 'a': 'ᵃ', 'b': 'ᵇ', 'c': 'ᶜ',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
};

const SUBSCRIPT: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  'a': 'ₐ', 'e': 'ₑ', 'i': 'ᵢ', 'n': 'ₙ', 'x': 'ₓ',
};

/**
 * Extracts the content of a LaTeX braced group `{...}`, handling nested braces.
 * Returns [content, rest] where rest is the string after the closing brace.
 */
function extractBraced(s: string): [string, string] {
  if (!s.startsWith('{')) {
    // No braces — single char
    return [s[0] || '', s.slice(1)];
  }
  let depth = 0;
  let i = 0;
  for (; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}') { depth--; if (depth === 0) break; }
  }
  return [s.slice(1, i), s.slice(i + 1)];
}

function toSuperscript(s: string): string {
  return s.split('').map(c => SUPERSCRIPT[c] ?? c).join('');
}

function toSubscript(s: string): string {
  return s.split('').map(c => SUBSCRIPT[c] ?? c).join('');
}

/**
 * Main converter: LaTeX string → readable Unicode text
 */
export function latexToReadable(latex: string): string {
  if (!latex) return '';
  let s = latex.trim();

  // Strip all inline math wrappers: $, \(, \)
  s = s.replace(/\\\(/g, '').replace(/\\\)/g, '').replace(/\$/g, '');

  let result = '';
  let i = 0;

  while (i < s.length) {
    const ch = s[i];

    // LaTeX command starting with backslash
    if (ch === '\\') {
      // Read command name (letters only)
      let cmd = '';
      let j = i + 1;
      while (j < s.length && /[a-zA-Z]/.test(s[j])) { cmd += s[j]; j++; }

      if (cmd === 'frac') {
        // \frac{num}{den} → num/den
        const [num, rest1] = extractBraced(s.slice(j).trimStart());
        const [den, rest2] = extractBraced(rest1.trimStart());
        result += `(${latexToReadable(num)})/(${latexToReadable(den)})`;
        s = rest2;
        i = 0;
        continue;
      } else if (cmd === 'sqrt') {
        const [inner, rest] = extractBraced(s.slice(j).trimStart());
        result += `√(${latexToReadable(inner)})`;
        s = rest;
        i = 0;
        continue;
      } else if (cmd === 'times') {
        result += ' × '; i = j; continue;
      } else if (cmd === 'div') {
        result += ' ÷ '; i = j; continue;
      } else if (cmd === 'pm') {
        result += ' ± '; i = j; continue;
      } else if (cmd === 'cdot' || cmd === 'cdotp') {
        result += ' · '; i = j; continue;
      } else if (cmd === 'leq') {
        result += ' ≤ '; i = j; continue;
      } else if (cmd === 'geq') {
        result += ' ≥ '; i = j; continue;
      } else if (cmd === 'neq') {
        result += ' ≠ '; i = j; continue;
      } else if (cmd === 'approx') {
        result += ' ≈ '; i = j; continue;
      } else if (cmd === 'infty') {
        result += '∞'; i = j; continue;
      } else if (cmd === 'pi') {
        result += 'π'; i = j; continue;
      } else if (cmd === 'angle') {
        result += '∠'; i = j; continue;
      } else if (cmd === 'circ') {
        result += '°'; i = j; continue;
      } else if (cmd === 'alpha') {
        result += 'α'; i = j; continue;
      } else if (cmd === 'beta') {
        result += 'β'; i = j; continue;
      } else if (cmd === 'theta') {
        result += 'θ'; i = j; continue;
      } else if (cmd === 'Delta' || cmd === 'delta') {
        result += 'Δ'; i = j; continue;
      } else if (cmd === 'left' || cmd === 'right') {
        // Skip \left( and \right) — just keep the bracket
        i = j; continue;
      } else if (cmd === '') {
        // Single special char like \{ \}
        const sc = s[i + 1];
        result += sc === '{' ? '(' : sc === '}' ? ')' : sc ?? '';
        i += 2; continue;
      } else {
        // Unknown command — skip it
        i = j; continue;
      }
    }

    // Superscript: x^{2} or x^2
    if (ch === '^') {
      const [exp, rest] = extractBraced(s.slice(i + 1).trimStart());
      result += toSuperscript(latexToReadable(exp));
      s = rest;
      i = 0;
      continue;
    }

    // Subscript: x_{n}
    if (ch === '_') {
      const [sub, rest] = extractBraced(s.slice(i + 1).trimStart());
      result += toSubscript(latexToReadable(sub));
      s = rest;
      i = 0;
      continue;
    }

    // Braced group {abc} → just abc
    if (ch === '{') {
      const [inner, rest] = extractBraced(s.slice(i));
      result += latexToReadable(inner);
      s = rest;
      i = 0;
      continue;
    }

    // Skip closing brace if encountered standalone
    if (ch === '}') { i++; continue; }

    // Normal character
    result += ch;
    i++;
  }

  // Clean up extra spaces
  return result.replace(/\s{2,}/g, ' ').trim();
}
