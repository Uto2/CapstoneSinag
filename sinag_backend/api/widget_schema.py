"""Validated presentation-only widgets; answer specifications stay private."""
import re
from rest_framework.exceptions import ValidationError
LAYOUTS={'basic','fractions','exponents_radicals','inequalities','trigonometry','scientific_notation'}
DENIED=re.compile(r'\\(?:href|url|includegraphics|html[a-z]*|class|style|cssId|def|gdef|newcommand|require|input|include|write|openout|catcode)\b',re.I)


def sanitize_latex(value):
    if not isinstance(value,str) or len(value)>30000 or DENIED.search(value) or re.search(r'[\x00-\x08]',value):raise ValidationError('Unsafe or oversized LaTeX content.')
    return value


def validate_content(value, depth=0):
    if depth > 20:raise ValidationError("Content nesting is too deep.")
    if isinstance(value,str):sanitize_latex(value)
    elif isinstance(value,list):
        for row in value:validate_content(row, depth + 1)
    elif isinstance(value,dict):
        for row in value.values():validate_content(row, depth + 1)


def validate_widget(config):
    from .visual_contract import widget, KINDS
    if isinstance(config,dict) and isinstance(config.get('mode'),str) and config['mode'] in KINDS:
        try:valid=widget(config)
        except (TypeError,ValueError,KeyError):valid=False
        if not valid:raise ValidationError('Invalid Wave 6 widget configuration.')
        validate_content(config)
        return config
    if not isinstance(config,dict) or set(config)-{'schema_version','mode','keypad_layout','readonly','student_tools','accessibility'}:raise ValidationError('Unsupported widget properties.')
    if type(config.get('schema_version')) is not int or config['schema_version']!=1 or config.get('mode')!='math_input':raise ValidationError('Only schema version 1 math_input is supported in Phase 5.')
    if config.get('keypad_layout','basic') not in LAYOUTS:raise ValidationError('Unknown keypad layout.')
    if 'readonly' in config and not isinstance(config['readonly'],bool):raise ValidationError('readonly must be boolean.')
    if 'student_tools' in config and config['student_tools'] not in ([],['keypad']):raise ValidationError('Unsupported tools.')
    a=config.get('accessibility')
    if not isinstance(a,dict) or set(a)!={'alt_text','numeric_fallback'} or not isinstance(a['alt_text'],str) or not 0<len(a['alt_text'].strip())<=400 or a['numeric_fallback'] is not True:raise ValidationError('Provide alt text and a numeric fallback.')
    validate_content(config)
    return config


def validate_answer_spec(spec, config=None):
    from .visual_grading import grade_visual
    from .visual_contract import KINDS
    if config and (not isinstance(spec,dict) or spec.get('kind') not in (['expression'] if config['mode']=='math_input' else KINDS[config['mode']]) or config.get('response_kind',spec.get('kind'))!=spec.get('kind')):raise ValidationError('Answer kind must match widget mode and response kind.')
    if not isinstance(spec,dict) or set(spec)-{'kind','expected','variables','tolerance'}:raise ValidationError('Unsupported answer specification.')
    try:
        from .visual_specialized import matches
        if config and config['mode']!='math_input' and not matches(config,spec.get('expected')):raise ValueError('Answer does not match scene')
        if not grade_visual(spec.get('expected'),spec):raise ValueError('Invalid expected expression')
    except (ValueError,TypeError):raise ValidationError('Provide a supported, bounded expression answer specification.') from None
    return spec
