import os
import django
from django.test import Client
import json

# Setup Django Environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from sinag_core.models import SinagUser, Skill, Problem, ScaffoldedStep

def setup_verification_test_data():
    """Creates a dummy skill."""
    print("📚 Creating dummy Math Skill...")
    skill, _ = Skill.objects.get_or_create(
        name="Linear Equations",
        defaults={'term_number': 2, 'grade_level': 8}
    )
    return skill

def run_tests():
    print("🚀 Starting Sprint 6 AI Verification Tests...\n")
    client = Client()

    # 1. Setup Teacher
    teacher, _ = SinagUser.objects.get_or_create(username='verify_teacher', defaults={'role': 'teacher'})
    if _: teacher.set_password('pass123'); teacher.save()

    # 2. Setup Data
    skill = setup_verification_test_data()

    # 3. Login as Teacher (Needed to review)
    print("🔑 Logging in as Teacher...")
    resp = client.post('/api/v1/auth/login/', 
                       json.dumps({'username': 'verify_teacher', 'password': 'pass123'}),
                       content_type='application/json')
    teacher_token = resp.json().get('access')

    # 4. Simulate the AI generating a problem and submitting it
    print("\n🤖 AI Engine generating a problem and sending it to the Review Queue...")
    ai_payload = {
        "skill_id": str(skill.id),
        "tier": "low_confidence",
        "payload": {
            "quest_name": "Solve for X",
            "problem_text": "Solve 2x + 5 = 15",
            "steps": [
                {"text": "Subtract 5 from both sides", "regex": "2x=10"},
                {"text": "Divide by 2", "regex": "x=5"}
            ]
        }
    }
    
    # We'll use the teacher token to submit for simplicity in testing
    resp = client.post('/api/v1/verification/submit/', 
                       json.dumps(ai_payload),
                       content_type='application/json',
                       HTTP_AUTHORIZATION=f'Bearer {teacher_token}')
    
    if resp.status_code == 201:
        queue_id = resp.json().get('queue_id')
        print(f"✅ AI Submission Successful! Added to queue: {queue_id}")
    else:
        print(f"❌ Failed to submit: {resp.content}")
        return

    # 5. Teacher fetches the queue
    print("\n👨‍🏫 Teacher fetching the Review Queue...")
    resp = client.get('/api/v1/verification/queue/', 
                      HTTP_AUTHORIZATION=f'Bearer {teacher_token}')
    queue_items = resp.json()
    print(f"Found {len(queue_items)} pending items.")
    print(f"Item Priority: {queue_items[-1]['tier']}") # Should be low_confidence
    
    # 6. Teacher reviews and edits the problem before approving
    print("\n✏️ Teacher editing a typo in the AI's question and Approving...")
    
    edited_payload = ai_payload["payload"]
    edited_payload["problem_text"] = "Solve exactly: 2x + 5 = 15 (Show your work!)" # Teacher edit
    
    review_data = {
        "status": "approved",
        "edited_payload": edited_payload
    }
    
    resp = client.post(f'/api/v1/verification/review/{queue_id}/', 
                       json.dumps(review_data),
                       content_type='application/json',
                       HTTP_AUTHORIZATION=f'Bearer {teacher_token}')
                       
    if resp.status_code == 200:
        print("✅ Review Processed Successfully!")
        print(resp.json()['message'])
    else:
        print(f"❌ Failed to review: {resp.content}")
        return
        
    # 7. Final Verification: Check if it actually went live in the database!
    print("\n🔍 Checking Live Database...")
    live_problem = Problem.objects.filter(text="Solve exactly: 2x + 5 = 15 (Show your work!)").first()
    if live_problem:
        steps_count = ScaffoldedStep.objects.filter(problem=live_problem).count()
        print(f"🎉 SUCCESS! The Problem is live with {steps_count} scaffolded steps!")
    else:
        print("❌ FAILED. Problem did not save to the live database.")
        
    print("\n🎉 Sprint 6 Verification Tests Complete!")

if __name__ == "__main__":
    run_tests()
