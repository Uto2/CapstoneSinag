import os
import re
import shutil
import time
from contextlib import closing
from pathlib import Path
import PyPDF2
from google.genai import errors as genai_errors, types as genai_types
from django.core.management.base import BaseCommand
from django.db import transaction
from dotenv import load_dotenv
from langchain_text_splitters import RecursiveCharacterTextSplitter
from backend_core.settings import BASE_DIR
from rag_engine.utils import EMBEDDING_MODEL, client, ingest_text_to_db, valid_vector
from sinag_core.models import CurriculumDocument, DocumentEmbedding

OFFICIAL_DEPED_DOMAINS = (
    ('Number and Algebra', 'number_and_algebra'),
    ('Measurement and Geometry', 'measurement_and_geometry'),
    ('Data and Probability', 'data_and_probability'),
)

LEGACY_UNDOMAINED_SOURCES = (
    'dummy.pdf',
    'Grade7-10_Math_Topics-1.txt',
    '[G7] Mathematics.pdf',
)


def extract_clean_pdf_text(pdf_path: str) -> str:
    text_parts = []
    with open(pdf_path, 'rb') as file:
        reader = PyPDF2.PdfReader(file)
        for page in reader.pages:
            raw = page.extract_text() or ''
            cleaned = ' '.join(raw.split())
            cleaned = re.sub(r'\s*(●|•)\s*', r'\n• ', cleaned)
            cleaned = re.sub(
                r'\s+(First Term|Second Term|Third Term|Content Standard|Performance Standard|Week Learning Competency)\b',
                r'\n\n\1',
                cleaned,
            )
            if cleaned.strip():
                text_parts.append(cleaned.strip())
    return '\n\n'.join(text_parts)


class Command(BaseCommand):
    help = (
        'Ingests a curriculum PDF/TXT or the complete official DepEd MATATAG 3-Term BOW pack, '
        'chunks it, embeds it with Google Gemini, and saves to the database.'
    )

    def add_arguments(self, parser):
        parser.add_argument('pdf_path', nargs='?', default='', help='Absolute path to a PDF or TXT file')
        parser.add_argument('--grade', type=int, default=None, help='Grade level (7-10) for single-file ingestion')
        parser.add_argument('--domain', default='', help='Optional domain matching Skill.domain')
        parser.add_argument(
            '--official-deped-pack',
            action='store_true',
            help='Ingest all 12 official DepEd MATATAG + Three-Term BOW + SLM curriculum files (Grades 7-10 x 3 Domains).',
        )
        parser.add_argument(
            '--source-dir',
            default='',
            help='Optional source directory containing the 12 DepEd_MATATAG_G*_3Term_BOW_CG.txt files.',
        )
        parser.add_argument(
            '--clean-legacy',
            action='store_true',
            help='Remove legacy un-domained placeholder curriculum documents (dummy.pdf, Grade7-10_Math_Topics-1.txt).',
        )

    def handle(self, *args, **kwargs):
        load_dotenv(os.path.join(BASE_DIR, '.env'))
        gemini_api_key = os.getenv('GEMINI_API_KEY')
        if not gemini_api_key or gemini_api_key == 'PASTE_YOUR_API_KEY_HERE':
            self.stdout.write(self.style.ERROR('[ERROR] Please paste your real GEMINI_API_KEY inside backend_core/.env!'))
            return

        if kwargs.get('official_deped_pack'):
            self._ingest_official_pack(
                source_dir=kwargs.get('source_dir') or '',
                clean_legacy=bool(kwargs.get('clean_legacy')),
            )
            return

        pdf_path = kwargs.get('pdf_path') or ''
        grade = kwargs.get('grade')
        if not pdf_path or grade is None:
            self.stdout.write(
                self.style.ERROR('[ERROR] Provide <pdf_path> and --grade <7..10>, or pass --official-deped-pack.')
            )
            return

        filename = os.path.basename(pdf_path)
        self.stdout.write(f'[INFO] Reading {filename}...')
        try:
            if filename.lower().endswith('.pdf'):
                text_content = extract_clean_pdf_text(pdf_path)
            elif filename.lower().endswith('.txt'):
                with open(pdf_path, 'r', encoding='utf-8') as file:
                    text_content = file.read()
            else:
                self.stdout.write(self.style.ERROR('[ERROR] Unsupported file type! Please provide a .pdf or .txt file.'))
                return
        except FileNotFoundError:
            self.stdout.write(self.style.ERROR(f'[ERROR] Could not find file: {pdf_path}'))
            return

        ingest_text_to_db(
            filename=filename,
            grade_level=str(grade),
            text_content=text_content,
            domain=kwargs.get('domain') or '',
            logger=lambda msg: self.stdout.write(msg),
        )

    def _ingest_official_pack(self, source_dir: str, clean_legacy: bool):
        data_dir = Path(BASE_DIR) / 'rag_engine' / 'curriculum_data'
        data_dir.mkdir(parents=True, exist_ok=True)
        src_dir = Path(source_dir) if source_dir else data_dir

        if src_dir.resolve() != data_dir.resolve() and src_dir.exists():
            for txt_file in src_dir.glob('DepEd_MATATAG_G*_3Term_BOW_CG.txt'):
                shutil.copyfile(txt_file, data_dir / txt_file.name)

        splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200, length_function=len)
        file_entries = []
        for grade in (7, 8, 9, 10):
            for domain_label, domain_slug in OFFICIAL_DEPED_DOMAINS:
                fname = f'DepEd_MATATAG_G{grade}_{domain_slug}_3Term_BOW_CG.txt'
                fpath = data_dir / fname
                if not fpath.exists():
                    raise FileNotFoundError(f'Missing official curriculum file: {fpath}')
                content = fpath.read_text(encoding='utf-8')
                chunks = splitter.split_text(content)
                file_entries.append((fname, str(grade), domain_label, chunks))

        all_chunks = [chunk for _, _, _, chunks in file_entries for chunk in chunks]
        self.stdout.write(
            f'[INFO] Embedding {len(all_chunks)} official DepEd curriculum chunks across 12 Grade x Domain files '
            f'using {EMBEDDING_MODEL}...'
        )

        all_vectors = []
        batch_size = 25
        with closing(client()) as ai:
            for start in range(0, len(all_chunks), batch_size):
                batch = all_chunks[start:start + batch_size]
                batch_contents = [
                    genai_types.Content(parts=[genai_types.Part.from_text(text=chunk_str)])
                    for chunk_str in batch
                ]
                for attempt in range(5):
                    try:
                        res = ai.models.embed_content(model=EMBEDDING_MODEL, contents=batch_contents)
                        break
                    except genai_errors.ClientError as err:
                        if getattr(err, 'code', None) == 429 and attempt < 4:
                            wait_sec = 25 * (attempt + 1)
                            self.stdout.write(
                                f'  [RATE-LIMIT] Free-tier 30k TPM quota reached at chunk {start}/{len(all_chunks)}; '
                                f'waiting {wait_sec}s before retry...'
                            )
                            time.sleep(wait_sec)
                        else:
                            raise
                if len(res.embeddings) != len(batch):
                    raise ValueError(
                        f'Expected {len(batch)} embeddings, received {len(res.embeddings)}.'
                    )
                for emb in res.embeddings:
                    vec = emb.values
                    if not valid_vector(vec):
                        raise ValueError('Invalid embedding vector returned from Gemini API.')
                    all_vectors.append(vec)

        offset = 0
        with transaction.atomic():
            if clean_legacy:
                deleted_count, _ = CurriculumDocument.objects.filter(
                    source_filename__in=LEGACY_UNDOMAINED_SOURCES
                ).delete()
                self.stdout.write(f'[CLEAN] Removed {deleted_count} legacy un-domained document/embedding records.')

            for fname, grade_str, domain_label, chunks in file_entries:
                CurriculumDocument.objects.filter(source_filename=fname).delete()
                for idx, chunk_text in enumerate(chunks):
                    vec = all_vectors[offset]
                    offset += 1
                    doc = CurriculumDocument.objects.create(
                        source_filename=fname,
                        grade_level=grade_str,
                        domain=domain_label,
                        chunk_index=idx,
                        content=chunk_text,
                    )
                    DocumentEmbedding.objects.create(
                        document=doc,
                        embedding_vector=vec,
                        model_version=EMBEDDING_MODEL,
                    )
                self.stdout.write(
                    f'  [OK] Grade {grade_str} | {domain_label}: indexed {len(chunks)} chunks ({fname})'
                )

        self.stdout.write(
            self.style.SUCCESS(
                f'[DONE] Successfully indexed {len(all_chunks)} official DepEd MATATAG 3-Term BOW chunks across all 12 Grade x Domain pairs!'
            )
        )
