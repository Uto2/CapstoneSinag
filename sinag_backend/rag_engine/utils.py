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
            model="gemini-3.5-flash",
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

def generate_module_lesson_draft(skill_name, focus_context=""):
    """
    Generates a structured lesson draft for a teacher's module using Google Gemini.
    """
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing from the .env file!")
        
    client = genai.Client(api_key=api_key)

    context = retrieve_relevant_chunks(skill_name)
    
    prompt = f"""
    You are 'SINAG', an expert Mathematics curriculum designer for Grade 7-10 students in the Philippines.
    Your goal is to draft a structured lesson based on the MATATAG curriculum.
    
    Here is the official MATATAG curriculum context to base your lesson on:
    {context}
    
    The topic is: {skill_name}
    Teacher's specific focus instructions: {focus_context if focus_context else 'Provide a comprehensive overview.'}
    
    Please provide the lesson in beautifully formatted Markdown. Include:
    1. A clear Title.
    2. Learning Objectives.
    3. An Introduction or Hook (real-world analogy).
    4. Key Concepts broken down clearly.
    5. Step-by-step Examples.
    6. A short Practice Check (2-3 questions) at the end.
    
    Use simple, engaging language suitable for high school students. Do not include markdown code block backticks around the entire response.
    """

    print(f"Calling Google Gemini API for lesson draft on {skill_name}...")
    start_time = time.time()
    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash",
            contents=prompt,
            config={"automatic_function_calling": {"disable": True}}
        )
        latency = int((time.time() - start_time) * 1000)
        
        token_count = 0
        if hasattr(response, 'usage_metadata') and response.usage_metadata:
            token_count = getattr(response.usage_metadata, 'total_token_count', 0)
            
        TelemetryLog.objects.create(
            endpoint_name='generate_module_lesson_draft',
            latency_ms=latency,
            token_count=token_count,
            is_success=True
        )
        return response.text
    except Exception as e:
        latency = int((time.time() - start_time) * 1000)
        TelemetryLog.objects.create(
            endpoint_name='generate_module_lesson_draft',
            latency_ms=latency,
            is_success=False,
            error_message=str(e)
        )
        raise

def generate_quiz_item(skill_name):
    """
    Generates a mathematically correct quiz problem and its required scaffolded steps using Google Gemini.
    Returns a dictionary matching the expected payload structure.
    """
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing from the .env file!")
        
    client = genai.Client(api_key=api_key)

    # Retrieve RAG context
    context = retrieve_relevant_chunks(skill_name)
    
    prompt = f"""
    You are 'SINAG', an expert Mathematics tutor generating quiz content based on the MATATAG K-12 curriculum.
    
    Official MATATAG curriculum context:
    {context}
    
    Generate a new practice problem for the skill: {skill_name}.
    Output ONLY valid JSON with NO markdown, NO code fences, NO extra text.

    Use this EXACT structure:
    {{
      "quest_name": "A short, engaging name for this practice quest",
      "problem_text": "The full text of the mathematical problem, written in plain English",
      "diagram_type": "svg",
      "diagram_data": "<svg viewBox=\"0 0 320 220\" xmlns=\"http://www.w3.org/2000/svg\">...</svg>",
      "diagram_alt_text": "A brief description of the geometric figure",
      "steps": [
        {{
          "instruction": "A short instruction for what the student must do in this step",
          "step_type": "text_input",
          "options": [],
          "answer_plain": "The exact expected answer in plain text",
          "answer_latex": "The answer in LaTeX for display"
        }}
      ]
    }}

    Rules:
    - If the skill involves geometry, trigonometry, or angles, generate a responsive, self-contained SVG diagram with viewBox="0 0 320 220". Use high-contrast colors (Stroke #0061a5, Background #f8fafc), angle arcs, and text labels. If no diagram is needed, set diagram_type to "none" and diagram_data to null.
    - Scaffolding must include 1 to 3 steps. Step 1 should ideally be conceptual (e.g. multiple_choice with options: ["Supplementary", "Complementary"]). Step 2/3 should be text_input (algebra/evaluation).
    - answer_plain must be plain text. Do NOT include regex or programming syntax in answer_plain.
    """

    print(f"Calling Google Gemini API to generate quiz for {skill_name}...")
    start_time = time.time()
    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash",
            contents=prompt,
            config={"automatic_function_calling": {"disable": True}}
        )
        latency = int((time.time() - start_time) * 1000)
        
        token_count = 0
        if hasattr(response, 'usage_metadata') and response.usage_metadata:
            token_count = getattr(response.usage_metadata, 'total_token_count', 0)
            
        TelemetryLog.objects.create(
            endpoint_name='generate_quiz_item',
            latency_ms=latency,
            token_count=token_count,
            is_success=True
        )
        
        # Parse JSON
        import json
        import re as re_module
        raw_text = response.text.strip()
        if raw_text.startswith("```json"):
            raw_text = raw_text[7:]
        if raw_text.startswith("```"):
            raw_text = raw_text[3:]
        if raw_text.endswith("```"):
            raw_text = raw_text[:-3]

        data = json.loads(raw_text.strip())

        # Auto-generate regex from answer_plain so the game engine can check answers
        # without exposing regex to teachers or the AI prompt
        for step in data.get('steps', []):
            plain = step.get('answer_plain', '').strip()
            if plain and 'regex' not in step:
                # Flexible regex: tolerate extra spaces around operators and around the whole answer
                escaped = re_module.escape(plain)
                escaped = re_module.sub(r'\\\\ ', r'\\s*', escaped)   # spaces become flexible
                step['regex'] = f'^\\s*{escaped}\\s*$'
            # Populate expected_display for legacy compatibility
            if plain and 'expected_display' not in step:
                step['expected_display'] = plain

        return data

    except Exception as e:
        latency = int((time.time() - start_time) * 1000)
        TelemetryLog.objects.create(
            endpoint_name='generate_quiz_item',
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
            model="gemini-3.5-flash",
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

def evaluate_student_answer(problem_text, expected_regex, student_answer, skill_name):
    """
    Uses Gemini to evaluate a student's math answer for semantic correctness and provides feedback.
    Returns a dict with 'is_correct' (boolean) and 'feedback' (string).
    """
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing from the .env file!")
        
    client = genai.Client(api_key=api_key)
    
    prompt = f"""
    You are 'SINAG', an expert Mathematics tutor evaluating a student's answer.
    
    Problem: {problem_text}
    Skill: {skill_name}
    Expected Regex Pattern (for reference): {expected_regex}
    Student's Answer: {student_answer}
    
    Determine if the student's answer is mathematically correct. 
    If they are incorrect, provide a very short, encouraging hint (1-2 sentences) explaining where they might have gone wrong without giving away the answer directly.
    If they are correct, provide a short congratulatory message.
    
    Provide the output strictly in JSON format:
    {{
      "is_correct": true,
      "feedback": "Your feedback string"
    }}
    """
    
    print(f"Calling Google Gemini API to evaluate answer for {skill_name}...")
    start_time = time.time()
    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash",
            contents=prompt,
            config={"automatic_function_calling": {"disable": True}}
        )
        latency = int((time.time() - start_time) * 1000)
        
        token_count = getattr(response.usage_metadata, 'total_token_count', 0) if hasattr(response, 'usage_metadata') else 0
            
        TelemetryLog.objects.create(
            endpoint_name='evaluate_student_answer',
            latency_ms=latency,
            token_count=token_count,
            is_success=True
        )
        
        import json
        raw_text = response.text.strip()
        if raw_text.startswith("```json"):
            raw_text = raw_text[7:]
        if raw_text.endswith("```"):
            raw_text = raw_text[:-3]
            
        return json.loads(raw_text.strip())
    except Exception as e:
        latency = int((time.time() - start_time) * 1000)
        TelemetryLog.objects.create(
            endpoint_name='evaluate_student_answer',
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
