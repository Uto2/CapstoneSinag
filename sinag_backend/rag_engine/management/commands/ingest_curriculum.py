import os
import PyPDF2
from google import genai
from django.core.management.base import BaseCommand
from langchain_text_splitters import RecursiveCharacterTextSplitter
from sinag_core.models import CurriculumDocument, DocumentEmbedding
from backend_core.settings import BASE_DIR
from dotenv import load_dotenv

class Command(BaseCommand):
    help = 'Ingests a curriculum PDF, chunks it, embeds it with Google Gemini, and saves to the database.'

    def add_arguments(self, parser):
        parser.add_argument('pdf_path', type=str, help='Absolute path to the PDF file')
        parser.add_argument('--grade', type=int, required=True, help='Grade level for this curriculum')
        parser.add_argument('--domain', default='', help='Optional domain matching Skill.domain (for example Algebra)')

    def handle(self, *args, **kwargs):
        pdf_path = kwargs['pdf_path']
        grade = kwargs['grade']
        filename = os.path.basename(pdf_path)

        # 1. Setup Gemini API
        load_dotenv(os.path.join(BASE_DIR, '.env'))
        gemini_api_key = os.getenv('GEMINI_API_KEY')
        
        if not gemini_api_key or gemini_api_key == "PASTE_YOUR_API_KEY_HERE":
            self.stdout.write(self.style.ERROR("❌ Please paste your real GEMINI_API_KEY inside backend_core/.env!"))
            return

        client = genai.Client(api_key=gemini_api_key)

        # 2. Extract Text
        self.stdout.write(f"📖 Reading {filename}...")
        text_content = ""
        try:
            if filename.lower().endswith('.pdf'):
                with open(pdf_path, 'rb') as file:
                    reader = PyPDF2.PdfReader(file)
                    for page in reader.pages:
                        page_text = page.extract_text()
                        if page_text:
                            text_content += page_text + "\n"
            elif filename.lower().endswith('.txt'):
                with open(pdf_path, 'r', encoding='utf-8') as file:
                    text_content = file.read()
            else:
                self.stdout.write(self.style.ERROR(f"❌ Unsupported file type! Please provide a .pdf or .txt file."))
                return
        except FileNotFoundError:
            self.stdout.write(self.style.ERROR(f"❌ Could not find file: {pdf_path}"))
            return

        from rag_engine.utils import ingest_text_to_db
        
        # 3. Ingest text into database (chunks and embeds)
        ingest_text_to_db(
            filename=filename, 
            grade_level=str(grade), 
            text_content=text_content, 
            domain=kwargs['domain'],
            logger=lambda msg: self.stdout.write(msg)
        )
