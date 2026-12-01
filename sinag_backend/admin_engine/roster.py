import csv
import io
import math
import zipfile
from xml.etree.ElementTree import ParseError
from defusedxml.common import DefusedXmlException
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill

HEADERS = ['lrn', 'first_name', 'last_name', 'email']
TEACHER_HEADERS = ['first_name', 'last_name', 'email']


def _headers_for_role(role: str) -> list[str]:
    return TEACHER_HEADERS if role == 'teacher' else HEADERS


def roster_template(role: str = 'student'):
    is_teacher = role == 'teacher'
    headers = _headers_for_role(role)
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = 'Roster'
    sheet.append(headers)
    sheet.freeze_panes = 'A2'
    last_col = 'C' if is_teacher else 'D'
    sheet.auto_filter.ref = f'A1:{last_col}1001'
    for cell in sheet[1]:
        cell.fill = PatternFill('solid', fgColor='042B58')
        cell.font = Font(color='FFFFFF', bold=True)
        cell.alignment = Alignment(vertical='center')
    sheet.row_dimensions[1].height = 27

    widths = [('A', 26), ('B', 26), ('C', 42)] if is_teacher else [('A', 22), ('B', 26), ('C', 26), ('D', 40)]
    for column, width in widths:
        sheet.column_dimensions[column].width = width
    if not is_teacher:
        for row in sheet.iter_rows(min_row=2, max_row=1001, min_col=1, max_col=1):
            row[0].number_format = '@'

    instructions = workbook.create_sheet('Instructions')
    lines = (
        [
            'SINAG teacher roster — fill the Roster sheet only',
            'Keep the three headers: first_name, last_name, email. Maximum 500 teachers per upload (2 MB).',
            'Teachers are unlimited on all SINAG school subscription tiers.',
            'Each teacher receives an official welcome email with their Teacher ID and temporary password.',
            'Use plain values. Formulas are rejected. Each teacher needs a unique valid email address.',
            'Example only — do not paste this fictional educator unless testing:',
            'Maria | Santos | maria.santos@school.edu.ph',
        ]
        if is_teacher
        else [
            'SINAG student roster — fill the Roster sheet only',
            'Keep the four headers. Maximum 1,000 students. Maximum file size 2 MB.',
            'Enter LRNs as 12 digits in the Text-formatted column. Preserve leading zeros.',
            'If Excel rounded an LRN, re-enter it from the official roster. Do not guess missing digits.',
            'Use plain values. Formulas are rejected. Each student needs a unique valid email.',
            'Preview first. Fix every row error before creating accounts.',
            'Example only — do not paste this fictional learner unless testing:',
            '012345678901 | Ana | Dela Cruz | ana@example.com',
        ]
    )
    for text in lines:
        instructions.append([text])
    instructions.column_dimensions['A'].width = 105
    instructions['A1'].font = Font(bold=True, color='042B58', size=14)
    result = io.BytesIO()
    workbook.save(result)
    return result.getvalue()


def read_roster(uploaded, role: str = 'student'):
    is_teacher = role == 'teacher'
    expected_headers = _headers_for_role(role)
    max_rows = 500 if is_teacher else 1000
    col_count = len(expected_headers)
    header_hint = ','.join(expected_headers)
    entity = 'teachers' if is_teacher else 'students'

    if uploaded.name.lower().endswith('.csv'):
        reader = csv.DictReader(io.StringIO(uploaded.read().decode('utf-8-sig')), strict=True)
        if reader.fieldnames != expected_headers:
            raise ValueError(f'Headers must be: {header_hint}')
        rows = []
        for row in reader:
            if not any(str(v or '').strip() for v in row.values()):
                continue
            rows.append(row)
            if len(rows) > max_rows:
                raise ValueError(f'The file must contain between 1 and {max_rows} {entity}.')
        return rows
    if not uploaded.name.lower().endswith('.xlsx'):
        raise ValueError('Upload an Excel .xlsx workbook or UTF-8 .csv file.')
    try:
        with zipfile.ZipFile(uploaded) as archive:
            if len(archive.infolist()) > 1000 or sum(item.file_size for item in archive.infolist()) > 20 * 1024 * 1024:
                raise ValueError('Workbook expanded contents exceed the 20 MB limit.')
        uploaded.seek(0)
        workbook = load_workbook(uploaded, read_only=True, data_only=False, keep_links=False)
        try:
            if 'Roster' not in workbook.sheetnames:
                raise ValueError('Use the Roster sheet from the SINAG Excel template.')
            sheet = workbook['Roster']
            if sheet.max_row > max_rows + 1 or sheet.max_column > col_count:
                raise ValueError(f'Roster supports {col_count} columns and up to {max_rows} {entity[:-1]} rows.')
            iterator = sheet.iter_rows()
            if [cell.value for cell in next(iterator)] != expected_headers:
                raise ValueError(f'Headers must be: {header_hint}')
            rows = []
            for number, cells in enumerate(iterator, 2):
                values = [cell.value for cell in cells]
                if any(cell.data_type == 'f' for cell in cells):
                    raise ValueError(f'Row {number}: formulas are unsupported. Paste plain values.')
                if not is_teacher:
                    lrn = values[0]
                    if isinstance(lrn, (int, float)) and not isinstance(lrn, bool):
                        if not math.isfinite(lrn) or lrn != int(lrn) or not 100_000_000_000 <= lrn <= 999_999_999_999:
                            raise ValueError(f'Row {number}: enter the original 12-digit LRN as Text.')
                        values[0] = str(int(lrn))
                rows.append(dict(zip(expected_headers, ['' if value is None else str(value) for value in values])))
            while rows and not any(rows[-1].values()):
                rows.pop()
            return rows
        finally:
            workbook.close()
    except (zipfile.BadZipFile, KeyError, StopIteration, ParseError, DefusedXmlException) as exc:
        raise ValueError('Invalid Excel workbook. Download and fill a fresh SINAG template.') from exc
