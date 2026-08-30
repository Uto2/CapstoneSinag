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

        # 3. Chunk the text
        self.stdout.write("✂️ Chopping text into chunks...")
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            length_function=len,
        )
        chunks = text_splitter.split_text(text_content)
        self.stdout.write(self.style.SUCCESS(f"✅ Created {len(chunks)} chunks!"))

        # 4. Generate Embeddings & Save to Database
        self.stdout.write("🧠 Connecting to Google Gemini to generate embeddings...")
        
        # Clear old data for this specific grade and file to prevent duplicates
        CurriculumDocument.objects.filter(grade_level=grade, source_filename=filename).delete()

        for i, chunk in enumerate(chunks):
            # Send chunk to Gemini
            try:
                result = client.models.embed_content(
                    model="gemini-embedding-2",
                    contents=chunk
                )
                embedding_vector = result.embeddings[0].values
            except Exception as e:
                self.stdout.write(self.style.ERROR(f"❌ Failed to embed chunk {i}: {e}"))
                continue

            # Save Curriculum Document (Text)
            doc = CurriculumDocument.objects.create(
                grade_level=grade,
                source_filename=filename,
                chunk_index=i,
                content=chunk
            )

            # Save Embedding (Math Vector)
            DocumentEmbedding.objects.create(
                document=doc,
                embedding_vector=embedding_vector
            )
            
            if i % 10 == 0:
                self.stdout.write(f"   Saved {i} / {len(chunks)} chunks...")

        self.stdout.write(self.style.SUCCESS(f"🎉 SUCCESS! Embedded and saved {len(chunks)} chunks for Grade {grade} into the database."))
