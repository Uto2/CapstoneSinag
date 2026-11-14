import json
import re
from pathlib import Path
from bs4 import BeautifulSoup

root = Path(__file__).resolve().parents[1]
soup = BeautifulSoup((root / 'output/deped-office-directory.html').read_text(encoding='utf8'), 'html.parser')
regions = []
for heading in soup.select('h4')[:18]:
    divisions = []
    for element in heading.find_all_next(['table', 'h4']):
        if element.name == 'h4':
            break
        for row in element.select('tr'):
            cells = row.find_all(['td', 'th'], recursive=False)
            if cells:
                name = re.sub(r'^\d+\.\s*', '', cells[0].get_text(' ', strip=True))
                if name and name.lower() != 'division' and name not in divisions:
                    divisions.append(name)
    regions.append({'name': heading.get_text(' ', strip=True), 'divisions': divisions})
result = {'source_url': 'https://www.deped.gov.ph/contact-us/regional-division-offices-directory/',
          'retrieved_on': '2026-11-14', 'regions': regions}
target = root / 'sinag_shared/deped_offices.json'
target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
print([(r['name'], len(r['divisions'])) for r in regions])
