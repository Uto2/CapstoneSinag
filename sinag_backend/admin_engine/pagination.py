"""Opt-in server-side pagination helpers for admin list endpoints.

Endpoints return a plain JSON list by default so existing callers and tests stay
100% backwards-compatible. When `?page=`, `?page_size=`, or `?paginate=1` is
supplied, endpoints return a structured paginated envelope:
    {
        "results": [...],
        "total": <int>,
        "page": <int>,
        "page_size": <int>,
        "total_pages": <int>,
        "summary": {...},   # optional aggregate counts across all pages
    }
"""
import math


def wants_pagination(request) -> bool:
    params = request.query_params
    return any(key in params for key in ('page', 'page_size', 'paginate'))


def parse_pagination_params(request, *, default_page_size: int = 20, max_page_size: int = 100) -> tuple[int, int]:
    try:
        page = int(request.query_params.get('page', 1))
    except (TypeError, ValueError):
        page = 1
    try:
        page_size = int(request.query_params.get('page_size', default_page_size))
    except (TypeError, ValueError):
        page_size = default_page_size
    page = max(1, page)
    page_size = max(1, min(page_size, max_page_size))
    return page, page_size


def paginate_queryset(queryset, request, *, default_page_size: int = 20, max_page_size: int = 100):
    """Slice a Django QuerySet at the database level and return (page_items, meta)."""
    page, page_size = parse_pagination_params(
        request, default_page_size=default_page_size, max_page_size=max_page_size
    )
    total = queryset.count()
    total_pages = max(1, math.ceil(total / page_size)) if total else 1
    if page > total_pages:
        page = total_pages
    offset = (page - 1) * page_size
    items = list(queryset[offset:offset + page_size])
    meta = {
        'total': total,
        'page': page,
        'page_size': page_size,
        'total_pages': total_pages,
    }
    return items, meta


def paginate_sequence(items, request, *, default_page_size: int = 20, max_page_size: int = 100):
    """Paginate an in-memory sequence and return (page_items, meta)."""
    page, page_size = parse_pagination_params(
        request, default_page_size=default_page_size, max_page_size=max_page_size
    )
    total = len(items)
    total_pages = max(1, math.ceil(total / page_size)) if total else 1
    if page > total_pages:
        page = total_pages
    offset = (page - 1) * page_size
    meta = {
        'total': total,
        'page': page,
        'page_size': page_size,
        'total_pages': total_pages,
    }
    return items[offset:offset + page_size], meta


def paginated_envelope(results, meta, *, summary=None):
    payload = {'results': results, **meta}
    if summary is not None:
        payload['summary'] = summary
    return payload
