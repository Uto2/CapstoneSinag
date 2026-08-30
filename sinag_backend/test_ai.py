import os
import django

# Safely load .env file
env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
with open(env_path, 'r', encoding='utf-8-sig') as f:
    for line in f:
        clean_line = line.strip()
        if clean_line and '=' in clean_line:
            key, value = clean_line.split('=', 1)
            os.environ.setdefault(key, value)


# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from rag_engine.utils import generate_remedial_lesson

def test_ai():
    print("-------------------------------------------------")
    print("🚀 INITIALIZING GOOGLE GEMINI AI (SINAG) 🚀")
    print("-------------------------------------------------\n")
    
    topic = "Linear Equations (MATATAG Grade 8)"
    struggle = "The student keeps adding instead of subtracting when moving variables across the equals sign."
    
    print(f"Topic: {topic}")
    print(f"Detected Struggle: {struggle}\n")
    print("Asking Gemini to generate a custom lesson... Please wait.\n")
    
    try:
        lesson = generate_remedial_lesson(topic, struggle)
        print("=" * 60)
        print("        GENERATED LESSON START")
        print("=" * 60)
        print()
        # Handle both string and list responses from Gemini
        if isinstance(lesson, str):
            print(lesson)
        elif isinstance(lesson, list):
            for block in lesson:
                if isinstance(block, dict) and 'text' in block:
                    print(block['text'])
                else:
                    print(block)
        else:
            print(lesson)
        print()
        print("=" * 60)
        print("        GENERATED LESSON END")
        print("=" * 60)
    except Exception as e:
        print(f"❌ Error communicating with Gemini: {str(e)}")
        print("Please check your GEMINI_API_KEY in the .env file!")

if __name__ == "__main__":
    test_ai()
