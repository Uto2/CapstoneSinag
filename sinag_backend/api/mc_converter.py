"""Deterministic, verified 4-option Multiple Choice generator for math quiz steps."""
import hashlib
import random
import re
from decimal import Decimal, InvalidOperation

from .grading import grade_answer, normalize_answer


_TERM_SIBLINGS = {
    'regular decagon': ['Irregular Decagon', 'Regular Octagon', 'Regular Hexagon'],
    'decagon': ['octagon', 'hexagon', 'pentagon'],
    'convex polygon': ['Non-convex polygon', 'Irregular polygon', 'Open figure'],
    'convex': ['non-convex', 'concave', 'irregular'],
    'regular': ['irregular', 'non-convex', 'concave'],
    'equal': ['unequal', 'supplementary', 'complementary'],
    'apple': ['Banana', 'Mango', 'Orange'],
    'convex if all interior angles < 180°': [
        'Convex if any interior angle > 180°',
        'Non-convex if all interior angles < 180°',
        'Convex if all interior angles = 90°',
    ],
    'draw arcs from vertex b intersecting both rays': [
        'Connect the endpoints of both rays directly',
        'Draw a single arc across only one ray',
        'Extend both rays past vertex B without intersecting',
    ],
    'draw arcs from intersecting points and connect intersection to b': [
        'Connect the two intersecting points directly without vertex B',
        'Draw a parallel line through one intersecting point only',
        'Measure the exterior angle and divide it by three',
    ],
    '(n-2)*180': ['(n+2)*180', '(n-2)*90', 'n*180'],
}


def canonical_answer_from_step(expected_display='', expected_regex=''):
    """Recover a clean, student-friendly answer string from expected_regex / expected_display."""
    raw_regex = (expected_regex or '').strip()
    raw_disp = (expected_display or '').strip()

    if raw_regex:
        cleaned = raw_regex
        cleaned = cleaned.replace(r'\s*', ' ').replace(r'\s+', ' ')
        # Unescape standard re.escape literals
        cleaned = re.sub(r'\\([+\-*/().^$?\[\]{}|,\\])', r'\1', cleaned)
        cleaned = re.sub(r'\s+', ' ', cleaned).strip()
        if cleaned and not any(tok in cleaned for tok in ('.*', '.+', '[', ']', '(?:', '|')):
            try:
                return normalize_answer(cleaned)
            except ValueError:
                pass

    if raw_disp:
        cleaned = raw_disp
        cleaned = re.sub(r'\\text\{([^}]*)\}', r'\1', cleaned)
        cleaned = re.sub(r'\\frac\{([^}]*)\}\{([^}]*)\}', r'\1/\2', cleaned)
        cleaned = cleaned.replace(r'^\circ', '°').replace(r'^{\circ}', '°')
        cleaned = cleaned.replace(r'\times', '*').replace(r'\ ', ' ')
        cleaned = cleaned.replace('{', '').replace('}', '')
        cleaned = re.sub(r'\s+', ' ', cleaned).strip()
        try:
            return normalize_answer(cleaned)
        except ValueError:
            pass

    return normalize_answer(raw_disp or raw_regex or '0')


def _format_decimal_like(template_str, value):
    if '.' in template_str:
        places = len(template_str.split('.', 1)[1])
        formatted = f'{value:.{places}f}'
        return formatted
    return str(int(value))


def _integer_distractors(n):
    candidates = []
    abs_n = abs(n)
    if abs_n == 0:
        deltas = [1, 2, -1, 3, 4]
    elif abs_n <= 12:
        deltas = [1, -1, 2, -2, 3, -3, 4]
    elif abs_n <= 50:
        deltas = [2, -2, 5, -5, 1, -1, 10, -10]
    elif abs_n <= 180:
        deltas = [5, -5, 10, -10, 15, -15, 2, -2]
    elif abs_n <= 1000:
        deltas = [10, -10, 20, -20, 60, -60, 100, -100, 180, -180]
    elif abs_n % 1000 == 0:
        deltas = [1000, -1000, 2000, -2000, 500, -500]
    elif abs_n % 100 == 0:
        deltas = [100, -100, 200, -200, 50, -50]
    else:
        deltas = [180, -180, 360, -360, 100, -100, 50, -50]

    for d in deltas:
        val = n + d
        if n > 0 and val <= 0:
            continue
        candidates.append(str(val))
    if n != 0 and n < 0:
        candidates.append(str(-n))
    if abs_n > 1:
        candidates.append(str(n * 2))
        if n > 2 and n % 2 == 0:
            candidates.append(str(n // 2))
    # Fallback positive offsets
    step = max(1, abs_n // 5)
    for k in range(1, 10):
        candidates.append(str(n + k * step))
    return candidates


def _decimal_distractors(text):
    try:
        dec = Decimal(text)
    except InvalidOperation:
        return []
    places = len(text.split('.', 1)[1]) if '.' in text else 1
    unit = Decimal(10) ** (-places)
    if places == 1:
        deltas = [Decimal('0.5'), Decimal('-0.5'), Decimal('1.0'), Decimal('-1.0'), Decimal('1.5'), Decimal('2.0'), unit, -unit]
    else:
        deltas = [unit * 5, -unit * 5, unit * 10, -unit * 10, Decimal('0.5'), Decimal('-0.5'), Decimal('1'), Decimal('-1'), unit, -unit]
    out = []
    for d in deltas:
        val = dec + d
        if dec > 0 and val <= 0:
            continue
        out.append(_format_decimal_like(text, val))
    for k in range(1, 8):
        out.append(_format_decimal_like(text, dec + Decimal(k)))
    return out


def _fraction_distractors(num, den):
    from math import gcd

    preferred = []
    fallback = []
    for dn, dd in [(1, 0), (-1, 0), (2, 0), (-2, 0), (0, 1), (0, -1), (1, 1), (-1, 1), (3, 0), (0, 2)]:
        nn = num + dn
        nd = den + dd
        if nd <= 1:
            continue
        if num > 0 and nn <= 0:
            continue
        if nn * den == num * nd:
            continue
        frac = f'{nn}/{nd}'
        if gcd(abs(nn), nd) == 1:
            preferred.append(frac)
        else:
            fallback.append(frac)
    if num > 1 and den > 0 and num != den and gcd(abs(den), num) == 1:
        preferred.append(f'{den}/{num}')
    for k in range(1, 12):
        nn = num + k
        if gcd(abs(nn), den) == 1:
            preferred.append(f'{nn}/{den}')
        else:
            fallback.append(f'{nn}/{den}')
    return preferred + fallback


def _perturb_numbers_in_string(text):
    """Generate distractors for structured strings containing one or more numbers."""
    matches = list(re.finditer(r'(?<![A-Za-z])-?\d+(?:\.\d+)?', text))
    if not matches:
        return []
    out = []

    def replace_span(span, new_val):
        return text[:span[0]] + new_val + text[span[1]:]

    # Try perturbing each numeric token in turn
    for m in matches:
        raw = m.group(0)
        if '.' in raw:
            variants = _decimal_distractors(raw)[:3]
        else:
            n = int(raw)
            variants = _integer_distractors(n)[:3]
        for v in variants:
            out.append(replace_span(m.span(), v))

    # Also try flipping + / - operators if algebraic
    if ' + ' in text:
        out.append(text.replace(' + ', ' - ', 1))
    if ' - ' in text:
        out.append(text.replace(' - ', ' + ', 1))
    if '+' in text and ' + ' not in text:
        out.append(text.replace('+', '-', 1))
    if '-' in text[1:] and ' - ' not in text:
        idx = text.find('-', 1)
        out.append(text[:idx] + '+' + text[idx + 1:])
    return out


def _algebra_distractors(text):
    out = []
    # Match monomials like -10x^7, 6a^3b^2, 2x, x^3
    exp_matches = list(re.finditer(r'\^(\d+)', text))
    for m in exp_matches:
        e = int(m.group(1))
        for de in (1, -1, 2):
            ne = e + de
            if ne >= 1 and ne != e:
                out.append(text[:m.start(1)] + str(ne) + text[m.end(1):])
    # Flip leading sign if negative
    if text.startswith('-'):
        out.append(text[1:])
    # Perturb leading coefficient
    lead = re.match(r'^(-?)(\d+)([A-Za-z])', text)
    if lead:
        sign = -1 if lead.group(1) else 1
        coef = sign * int(lead.group(2))
        rest = text[lead.end(2):]
        for alt in _integer_distractors(coef)[:4]:
            out.append(f'{alt}{rest}')
    elif re.match(r'^[A-Za-z]', text):
        out.append(f'2{text}')
        out.append(f'3{text}')
    out.extend(_perturb_numbers_in_string(text))
    return out


def generate_mc_options(correct_answer, *, seed_key=''):
    """Return (options, normalized_correct, escaped_regex) with 4 distinct verified choices."""
    correct = normalize_answer(correct_answer)
    low = correct.casefold()

    raw_candidates = []
    if low in _TERM_SIBLINGS:
        raw_candidates.extend(_TERM_SIBLINGS[low])
    elif re.fullmatch(r'-?\d+', correct):
        raw_candidates.extend(_integer_distractors(int(correct)))
    elif re.fullmatch(r'-?\d+\.\d+', correct):
        raw_candidates.extend(_decimal_distractors(correct))
    elif re.fullmatch(r'-?\d+/\d+', correct):
        n_s, d_s = correct.split('/', 1)
        raw_candidates.extend(_fraction_distractors(int(n_s), int(d_s)))
    elif re.fullmatch(r'(-?\d+(?:\.\d+)?)\s*(%|°|degrees|cm|m|km|mm|in|ft|kg|g|ml|mL|L|hrs?|hours?|mins?|minutes?|secs?|seconds?)', correct, re.I):
        m = re.fullmatch(r'(-?\d+(?:\.\d+)?)(\s*(?:%|°|degrees|cm|m|km|mm|in|ft|kg|g|ml|mL|L|hrs?|hours?|mins?|minutes?|secs?|seconds?))', correct, re.I)
        num_part, unit_part = m.group(1), m.group(2)
        alts = _decimal_distractors(num_part) if '.' in num_part else _integer_distractors(int(num_part))
        raw_candidates.extend([f'{a}{unit_part}' for a in alts])
    elif re.search(r'[A-Za-z]\^|\([A-Za-z]|^-?\d*[A-Za-z](?:\^\d+)?$', correct):
        raw_candidates.extend(_algebra_distractors(correct))
    else:
        raw_candidates.extend(_perturb_numbers_in_string(correct))

    # Deduplicate and verify distractors do not collide with the correct answer
    escaped_regex = re.escape(correct).replace(r'\ ', r'\s*')
    distractors = []
    seen = {correct.casefold()}
    for cand in raw_candidates:
        try:
            norm = normalize_answer(str(cand))
        except ValueError:
            continue
        key = norm.casefold()
        if not norm or key in seen:
            continue
        if grade_answer(escaped_regex, norm, step_type='multiple_choice', options=[correct, norm])[0]:
            continue
        seen.add(key)
        distractors.append(norm)
        if len(distractors) == 3:
            break

    # Final safety fallback if any exotic text had < 3 generated distractors
    fallback_idx = 1
    while len(distractors) < 3:
        candidate = f'None of these ({fallback_idx})' if fallback_idx > 1 else 'Cannot be determined'
        if fallback_idx == 2:
            candidate = 'None of the above'
        elif fallback_idx == 3:
            candidate = 'Insufficient information'
        fallback_idx += 1
        norm = normalize_answer(candidate)
        if norm.casefold() not in seen:
            seen.add(norm.casefold())
            distractors.append(norm)

    options = [correct] + distractors[:3]
    digest = hashlib.sha256(f'{seed_key}|{correct}'.encode('utf-8')).hexdigest()
    rng = random.Random(int(digest[:16], 16))
    rng.shuffle(options)

    matches = sum(
        1 for opt in options
        if grade_answer(escaped_regex, opt, step_type='multiple_choice', options=options)[0]
    )
    if matches != 1 or len(options) != 4:
        raise ValueError(f'Failed to build valid 4-choice MC options for {correct!r}: {options!r}')
    return options, correct, escaped_regex
