import os
import django
import math
from dotenv import load_dotenv
from google import genai

# Setup Django Environment (Needed to test outside of manage.py)
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from sinag_core.models import CurriculumDocument, DocumentEmbedding

def cosine_similarity(vec_a, vec_b):
    """Calculates the mathematical similarity between two AI vectors."""
    dot_product = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    return dot_product / (norm_a * norm_b)

def test_rag_search():
    print("🔍 Testing the AI RAG Engine...\n")
    
    # 1. Connect to Gemini
    load_dotenv(os.path.join(django.conf.settings.BASE_DIR, '.env'))
    api_key = os.getenv('GEMINI_API_KEY')
    client = genai.Client(api_key=api_key)
    
    # 2. Simulate a Student asking a question
    student_question = "How do I add fractions with different denominators?"
    print(f"🧑‍🎓 Student Question: '{student_question}'")
    
    # 3. Convert the question into a Math Vector
    print("🧠 Asking Gemini to convert the question into a math vector...")
    response = client.models.embed_content(
        model="gemini-embedding-2",
        contents=student_question
    )
    question_vector = response.embeddings[0].values
    
    # 4. Search the Database!
    print("📚 Searching the PostgreSQL database for the closest match...\n")
    best_match = None
    highest_score = -1
    
    all_embeddings = DocumentEmbedding.objects.select_related('document').all()
    
    if not all_embeddings.exists():
        print("❌ ERROR: Your database is empty! Did you run the ingestion script successfully?")
        return

    for doc_emb in all_embeddings:
        db_vector = doc_emb.embedding
        score = cosine_similarity(question_vector, db_vector)
        
        if score > highest_score:
            highest_score = score
            best_match = doc_emb.document
            
    print("✅ MATCH FOUND!")
    print(f"Similarity Score: {highest_score:.4f} (Higher is better)")
    print(f"Source File: {best_match.source_filename}")
    print(f"Grade Level: {best_match.grade_level}")
    print(f"\n--- Curriculum Text Found ---\n{best_match.content.strip()}\n-----------------------------")

if __name__ == "__main__":
    test_rag_search()
