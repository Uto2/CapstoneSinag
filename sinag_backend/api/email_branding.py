from email.message import MIMEPart
from pathlib import Path
from django.conf import settings


LOGO_CID = 'sinag-yellow-book-logo'

_CANDIDATE_LOGO_PATHS = (
    Path(__file__).resolve().parent / 'static' / 'api' / 'email' / 'sinag-yellow-book-logo.png',
    Path(settings.BASE_DIR).parent / 'output' / 'logos' / 'sinag-yellow-book-logo.png',
    Path(settings.BASE_DIR).parent / 'sinag_admin' / 'public' / 'sinag-yellow-book-logo.png',
)


def resolve_brand_logo_path() -> Path | None:
    for candidate in _CANDIDATE_LOGO_PATHS:
        if candidate.is_file():
            return candidate
    return None


def get_logo_src() -> str:
    configured = getattr(settings, 'EMAIL_LOGO_URL', '').strip()
    if configured:
        return configured
    if resolve_brand_logo_path() is not None:
        return f'cid:{LOGO_CID}'
    return ''


def attach_brand_logo(message) -> bool:
    """
    Attach the official SINAG yellow-book logo PNG as an inline CID MIMEPart
    when `EMAIL_LOGO_URL` is not overriding with an external HTTPS URL.
    """
    if getattr(settings, 'EMAIL_LOGO_URL', '').strip():
        return False
    logo_path = resolve_brand_logo_path()
    if logo_path is None:
        return False
    try:
        data = logo_path.read_bytes()
        part = MIMEPart()
        part.set_content(
            data,
            maintype='image',
            subtype='png',
            disposition='inline',
            cid=f'<{LOGO_CID}>',
            filename='sinag-yellow-book-logo.png',
        )
        message.attach(part)
        return True
    except Exception:
        return False
