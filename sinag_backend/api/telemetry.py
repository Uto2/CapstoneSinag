"""Request attribution and optional configured usage estimates; no guessed prices."""
import json
import os
from contextvars import ContextVar
from decimal import Decimal, InvalidOperation

_request = ContextVar('sinag_telemetry_request', default=None)


class TelemetryContextMiddleware:
    def __init__(self, get_response): self.get_response = get_response
    def __call__(self, request):
        token = _request.set(request)
        try: return self.get_response(request)
        finally: _request.reset(token)


def usage_fields(response=None, model_name=''):
    request = _request.get()
    user = (
        getattr(request, '_sinag_auth_user', None)
        or getattr(request, '_force_auth_user', None)
        or getattr(request, 'user', None)
    )
    fields = {'school_id': user.school_id if user and user.is_authenticated else None, 'model_name': model_name}
    usage = getattr(response, 'usage_metadata', None)
    # Include thought/output tokens in costs only when the SDK explicitly reports
    # them. Cached input rates and all prices must be supplied by the operator.
    prompt = getattr(usage, 'prompt_token_count', None)
    output = getattr(usage, 'candidates_token_count', None)
    thought = getattr(usage, 'thoughts_token_count', None)
    cached = getattr(usage, 'cached_content_token_count', 0) or 0
    valid = lambda value: isinstance(value, int) and not isinstance(value, bool) and value >= 0
    if valid(prompt): fields['input_tokens'] = prompt
    if valid(output): fields['output_tokens'] = output + (thought if valid(thought) else 0)
    if not valid(prompt) or not valid(output) or not valid(cached) or cached > prompt: return fields
    total = getattr(usage, 'total_token_count', None)
    if not valid(total) or total != prompt + fields['output_tokens']: return fields
    try:
        pricing = json.loads(os.getenv('SINAG_AI_PRICING', '{}')).get(model_name, {})
        version = pricing.get('version', '')
        if not isinstance(version, str) or not version or len(version) > 100: return fields
        input_rate = Decimal(str(pricing['input_usd_per_million']))
        output_rate = Decimal(str(pricing['output_usd_per_million']))
        cached_rate = Decimal(str(pricing['cached_input_usd_per_million'])) if cached else Decimal(0)
        if not all(value.is_finite() and value >= 0 for value in [input_rate, output_rate, cached_rate]): return fields
        cost = ((prompt-cached)*input_rate + cached*cached_rate + fields['output_tokens']*output_rate) / Decimal(1_000_000)
        if cost >= Decimal('10000000000'): return fields
        fields.update(estimated_cost_usd=cost.quantize(Decimal('.00000001')), pricing_version=version)
    except (ValueError, TypeError, KeyError, InvalidOperation, AttributeError): pass
    return fields
