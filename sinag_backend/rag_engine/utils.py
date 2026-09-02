import warnings
warnings.filterwarnings("ignore")  # Must be FIRST before any other imports

import os
import time
from google import genai
from sinag_core.models import TelemetryLog, CurriculumDocument, DocumentEmbedding
from langchain_text_splitters import RecursiveCharacterTextSplitter
from django.db import transaction

# Suppress non-critical warnings for cleaner output
warnings.filterwarnings("ignore")


class NoCurriculumContextError(ValueError):
    """Raised when no sufficiently relevant indexed curriculum supports a request."""


MIN_RELEVANCE_SCORE = float(os.getenv("RAG_MIN_RELEVANCE_SCORE", "0.35"))

def get_embedding(text):
    """Generates a text embedding vector using Google Gemini API."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing from the .env file!")
    
    client = genai.Client(api_key=api_key)
    try:
        response = client.models.embed_content(
            model="gemini-embedding-2",
            contents=text
        )
        return response.embeddings[0].values
    except Exception as e:
        print(f"Embedding error: {e}")
        return []

def retrieve_relevant_chunks(query_text, top_k=3):
    """Retrieves top_k most similar curriculum chunks using cosine similarity."""
    from sinag_core.models import DocumentEmbedding
    import math

    query_vector = get_embedding(query_text)
    if not query_vector:
        return ""

    def cosine_similarity(v1, v2):
        if not v1 or not v2 or len(v1) != len(v2): return 0
        dot = sum(a*b for a, b in zip(v1, v2))
        mag1 = math.sqrt(sum(a*a for a in v1))
        mag2 = math.sqrt(sum(b*b for b in v2))
        if mag1 == 0 or mag2 == 0: return 0
        return dot / (mag1 * mag2)

    # Fetch all embeddings (in-memory search for prototype)
    embeddings = DocumentEmbedding.objects.select_related('document').all()
    if not embeddings.exists():
        raise NoCurriculumContextError("No curriculum files have been indexed yet.")
    
    scored_chunks = []
    for emb in embeddings:
        if not emb.embedding_vector:
            continue
        sim = cosine_similarity(query_vector, emb.embedding_vector)
        scored_chunks.append((sim, emb.document.content))
        
    scored_chunks.sort(key=lambda x: x[0], reverse=True)
    top_chunks = [item for item in scored_chunks[:top_k] if item[0] >= MIN_RELEVANCE_SCORE]
    if not top_chunks:
        raise NoCurriculumContextError(
            "No indexed curriculum file is relevant enough to this topic. Upload the appropriate file first."
        )
    
    context = "\n\n---\n\n".join([c[1] for c in top_chunks])
    return context

def generate_remedial_lesson(topic_name, student_struggle_description):
    """
    Generates a personalized, step-by-step remedial lesson using Google Gemini.
    Uses the official Google GenAI SDK (no AFC warnings).
    """
    
    # 1. Initialize the Google Gemini AI Client
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing from the .env file!")
        
    client = genai.Client(api_key=api_key)

    # Retrieve RAG context
    context = retrieve_relevant_chunks(topic_name)
    
    # 2. Build the exact prompt (This is where you control HOW the AI talks)
    prompt = f"""
    You are 'SINAG', an expert, highly encouraging Mathematics tutor for Grade 7-10 students in the Philippines.
    Your goal is to provide a step-by-step remedial lesson based on the MATATAG curriculum.
    
    Here is the official MATATAG curriculum context to base your lesson on:
    {context}
    
    The student is currently struggling with: {topic_name}
    Specifically, the BKT engine detected they are making this mistake: {student_struggle_description}
    
    Please provide:
    1. A short, highly encouraging introductory message.
    2. A simple real-world analogy explaining the concept.
    3. A clear, step-by-step breakdown of how to solve a basic problem in this topic to correct their specific mistake.
    4. Keep the tone friendly, use simple English, and format beautifully with markdown.
    """

    # 3. Generate the AI Response using the official SDK
    print(f"Calling Google Gemini API for {topic_name}...")
    start_time = time.time()
    try:
        response = client.models.generate_content(
            model="gemini-3.6-flash",
            contents=prompt,
            config={"automatic_function_calling": {"disable": True}}
        )
        latency = int((time.time() - start_time) * 1000)
        
        token_count = 0
        if hasattr(response, 'usage_metadata') and response.usage_metadata:
            token_count = getattr(response.usage_metadata, 'total_token_count', 0)
            
        TelemetryLog.objects.create(
            endpoint_name='generate_remedial_lesson',
            latency_ms=latency,
            token_count=token_count,
            is_success=True
        )
        return response.text
    except Exception as e:
        latency = int((time.time() - start_time) * 1000)
        TelemetryLog.objects.create(
            endpoint_name='generate_remedial_lesson',
            latency_ms=latency,
            is_success=False,
            error_message=str(e)
        )
        raise

def generate_hint(problem_text, step_regex, step_order, skill_name):
    """
    Generates a personalized, step-specific hint using Google Gemini.
    """
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing from the .env file!")
        
    client = genai.Client(api_key=api_key)

    # Retrieve RAG context
    context = retrieve_relevant_chunks(f"{skill_name} {problem_text}")
    
    prompt = f"""
    You are 'SINAG', an expert, highly encouraging Mathematics tutor for Grade 7-10 students in the Philippines.
    
    Here is the official MATATAG curriculum context to base your hint on:
    {context}
    
    The student is stuck on a math problem: "{problem_text}"
    They are currently on Step {step_order} which involves the skill: "{skill_name}".
    The exact answer expected for this step matches this pattern/value: "{step_regex}".
    
    Please provide a very short, 1-2 sentence hint to help them figure out Step {step_order}.
    DO NOT just give them the exact answer. Guide them on what to do next.
    """

    print(f"Calling Google Gemini API to generate hint for Step {step_order}...")
    start_time = time.time()
    try:
        response = client.models.generate_content(
            model="gemini-3.6-flash",
            contents=prompt,
            config={"automatic_function_calling": {"disable": True}}
        )
        latency = int((time.time() - start_time) * 1000)
        
        token_count = 0
        if hasattr(response, 'usage_metadata') and response.usage_metadata:
            token_count = getattr(response.usage_metadata, 'total_token_count', 0)
            
        TelemetryLog.objects.create(
            endpoint_name='generate_hint',
            latency_ms=latency,
            token_count=token_count,
            is_success=True
        )
        return response.text
    except Exception as e:
        latency = int((time.time() - start_time) * 1000)
        TelemetryLog.objects.create(
            endpoint_name='generate_hint',
            latency_ms=latency,
            is_success=False,
            error_message=str(e)
        )
        raise

def ingest_text_to_db(filename, grade_level, text_content, logger=None):
    """
    Core function to ingest text into the RAG database.
    Splits text, generates embeddings with Gemini, and saves chunks.
    """
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing from the .env file!")
        
    client = genai.Client(api_key=api_key)
    
    if not text_content or not text_content.strip():
        raise ValueError("No text content was provided to ingest.")

    # 2. Chunk the text
    if logger: logger("✂️ Chopping text into chunks...")
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=1000,
        chunk_overlap=200,
        length_function=len,
    )
    chunks = text_splitter.split_text(text_content)
    if logger: logger(f"✅ Created {len(chunks)} chunks!")

    # Generate all embeddings before replacing existing data, so a failed
    # re-upload cannot destroy the last usable index.
    if logger: logger("🧠 Connecting to Google Gemini to generate embeddings...")
    embedded_chunks = []
    for i, chunk in enumerate(chunks):
        try:
            result = client.models.embed_content(
                model="gemini-embedding-2",
                contents=chunk
            )
            embedding_vector = result.embeddings[0].values
        except Exception as e:
            if logger: logger(f"❌ Failed to embed chunk {i}: {e}")
            continue

        embedded_chunks.append((i, chunk, embedding_vector))

    if not embedded_chunks:
        raise RuntimeError("No chunks could be embedded; the existing curriculum index was preserved.")

    with transaction.atomic():
        CurriculumDocument.objects.filter(source_filename=filename).delete()
        for index, chunk, embedding_vector in embedded_chunks:
            doc = CurriculumDocument.objects.create(
                grade_level=grade_level,
                source_filename=filename,
                chunk_index=index,
                content=chunk,
            )
            DocumentEmbedding.objects.create(document=doc, embedding_vector=embedding_vector)

    saved_count = len(embedded_chunks)
    if logger: logger(f"Successfully embedded and saved {saved_count} chunks for {filename}.")
    return saved_count
