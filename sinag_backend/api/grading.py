"""Bounded math-answer normalization; no symbolic evaluation or executable input."""
import re
import unicodedata
from fractions import Fraction
from decimal import Decimal
from re import _parser, _constants

MAX_ANSWER_LENGTH = 128


class InvalidAnswerPattern(ValueError):
    pass


def normalize_answer(answer):
    if len(str(answer)) > 512:
        raise ValueError('Provide an answer between 1 and 128 characters.')
    value = unicodedata.normalize('NFKC', str(answer)).replace('\u2212', '-').replace('\u2044', '/')
    value = re.sub(r'\s+', ' ', value).strip()
    if not value or len(value) > MAX_ANSWER_LENGTH:
        raise ValueError('Provide an answer between 1 and 128 characters.')
    return value


def validated_pattern(pattern):
    if not isinstance(pattern, str) or not pattern or len(pattern) > 255:
        raise InvalidAnswerPattern('Provide a specific answer pattern of at most 255 characters.')
    try:
        tree = _parser.parse(pattern, re.IGNORECASE)
    except re.error as error:
        raise InvalidAnswerPattern('The answer pattern is invalid.') from error
    counts = {'repeat': 0, 'unbounded': 0, 'branch': 0, 'space': 0}
    def walk(nodes):
        for op, arg in nodes:
            if op in (_constants.LITERAL, _constants.AT, _constants.CATEGORY):
                continue
            if op == _constants.IN:
                if any(token not in (_constants.LITERAL, _constants.RANGE, _constants.CATEGORY) for token, _ in arg):
                    raise InvalidAnswerPattern('Negated or unsupported character classes are not allowed.')
            elif op == _constants.SUBPATTERN:
                if arg[1] or arg[2]:
                    raise InvalidAnswerPattern('Inline pattern flags are not supported.')
                walk(arg[3])
            elif op == _constants.BRANCH:
                counts['branch'] += 1
                if counts['branch'] > 1 or len(arg[1]) > 8:
                    raise InvalidAnswerPattern('Use at most one group of eight answer alternatives.')
                for branch in arg[1]:
                    walk(branch)
            elif op in (_constants.MAX_REPEAT, _constants.MIN_REPEAT):
                low, high, child = arg
                # All grading inputs have whitespace runs collapsed to one space.
                # Optional spaces between equation tokens therefore cannot consume
                # long overlapping runs. Keep ordinary legacy equation patterns.
                if low == 0 and high == _constants.MAXREPEAT and list(child) == [(_constants.IN, [(_constants.CATEGORY, _constants.CATEGORY_SPACE)])]:
                    counts['space'] += 1
                    if counts['space'] > 12:
                        raise InvalidAnswerPattern('Use at most twelve optional whitespace separators.')
                    continue
                counts['repeat'] += 1
                counts['unbounded'] += high == _constants.MAXREPEAT
                if counts['repeat'] > 4 or counts['unbounded'] > 2 or (high != _constants.MAXREPEAT and high > 128):
                    raise InvalidAnswerPattern('The answer pattern has excessive repetition.')
                if high > 1 and (len(child) != 1 or child[0][0] not in (_constants.LITERAL, _constants.IN, _constants.CATEGORY)):
                    raise InvalidAnswerPattern('Repeated groups and nested repetition are not allowed.')
                walk(child)
            else:
                raise InvalidAnswerPattern('Wildcards, lookarounds and backreferences are not supported.')
    walk(tree)
    compiled = re.compile(pattern, re.IGNORECASE)
    if compiled.fullmatch('') is not None:
        raise InvalidAnswerPattern('The answer pattern cannot accept an empty answer.')
    return compiled, tree


def numeric_value(value):
    value = re.sub(r'\s*/\s*', '/', value)
    try:
        if re.fullmatch(r'[+-]?\d{1,40}/[+-]?\d{1,40}', value):
            numerator, denominator = value.split('/')
            return Fraction(int(numerator), int(denominator))
        if re.fullmatch(r'[+-]?(?:\d{1,40}(?:\.\d{0,40})?|\.\d{1,40})(?:[eE][+-]?\d{1,2})?', value):
            return Fraction(Decimal(value))
    except (ValueError, ZeroDivisionError):
        pass
    return None


def literal_target(tree):
    chars = []
    for op, arg in tree:
        if op == _constants.LITERAL:
            chars.append(chr(arg))
        elif op == _constants.AT:
            continue
        elif op == _constants.SUBPATTERN:
            target = literal_target(arg[3])
            if target is None:
                return None
            chars.append(target)
        elif op in (_constants.MAX_REPEAT, _constants.MIN_REPEAT) and arg[0] == 0 and len(arg[2]) == 1 and arg[2][0] == (_constants.IN, [(_constants.CATEGORY, _constants.CATEGORY_SPACE)]):
            continue
        else:
            return None
    return ''.join(chars)


def grade_answer(pattern, answer, *, step_type='text_input', options=None, answer_spec=None):
    if step_type == 'widget' and isinstance(answer_spec,dict) and answer_spec.get('kind')!='expression':
        import json
        from .visual_grading import grade_visual,parse_visual_answer
        value=parse_visual_answer(answer,answer_spec.get('kind'))
        return grade_visual(value,answer_spec),json.dumps(value,separators=(',',':'),allow_nan=False)
    normalized = normalize_answer(answer)
    if step_type == 'widget':
        from .visual_grading import grade_expression
        return grade_expression(normalized,answer_spec), normalized
    if step_type == 'multiple_choice' and normalized.casefold() not in {normalize_answer(choice).casefold() for choice in (options or [])}:
        raise ValueError('Select one of the available choices.')
    compiled, tree = validated_pattern(pattern)
    if compiled.fullmatch(normalized):
        return True, normalized
    numeric = numeric_value(normalized)
    target = literal_target(tree)
    if numeric is not None and target is not None and compiled.fullmatch(target):
        expected = numeric_value(normalize_answer(target))
        if expected is not None:
            return numeric == expected, normalized
    if numeric is not None:
        # Canonical exact forms cover legacy alternatives without inventing targets.
        candidates = [str(numeric.numerator) if numeric.denominator == 1 else str(numeric), str(numeric)]
        if any(compiled.fullmatch(candidate) for candidate in candidates):
            return True, normalized
    return False, normalized
