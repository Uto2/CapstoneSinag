import json
import re
from pathlib import Path


DIRECTORY = json.loads((Path(__file__).resolve().parents[2] / 'sinag_shared/deped_offices.json').read_text(encoding='utf8'))


def validate_school_location(code, region, division):
    if not re.fullmatch(r'[0-9]{6}', code):
        raise ValueError('DepEd School ID must contain exactly six digits.')
    if not region or len(region) > 100 or not division or len(division) > 150:
        raise ValueError('Provide a region (up to 100 characters) and schools division (up to 150 characters).')
    selected = next((row for row in DIRECTORY['regions'] if row['name'] == region), None)
    if selected and division in selected['divisions']:
        return False
    known_elsewhere = any(division in row['divisions'] for row in DIRECTORY['regions'])
    if selected and known_elsewhere:
        raise ValueError('That division belongs to a different region. Choose a division for the selected region.')
    return True
