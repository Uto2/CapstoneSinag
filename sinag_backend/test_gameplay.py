import os
import django
from django.test import Client
import json

# Setup Django Environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from sinag_core.models import SinagUser, Class, Enrollment, Skill, QuestLine, Problem, ScaffoldedStep

def setup_gameplay_test_data():
    """Sets up a complete gamplay scenario."""
    print("📚 Building the curriculum database...")
    
    # Create Teacher & Class
    teacher, _ = SinagUser.objects.get_or_create(username='gameplay_teacher', defaults={'role': 'teacher'})
    if _: teacher.set_password('pass123'); teacher.save()
    
    math_class, _ = Class.objects.get_or_create(name="Algebra 101", teacher=teacher, defaults={'grade_level': 8, 'invite_code': 'ALG101'})
    
    # Create Student & Enroll
    student, _ = SinagUser.objects.get_or_create(username='gameplay_student', defaults={'role': 'student', 'current_xp': 5}) # Start with 5 XP to buy a hint
    if _: student.set_password('pass123'); student.save()
    
    Enrollment.objects.get_or_create(student=student, enrolled_class=math_class)
    
    # Create Skill, Quest, Problem, Step
    skill, _ = Skill.objects.get_or_create(name="Factoring Quadratics", defaults={'term_number': 3, 'grade_level': 8})
    quest, _ = QuestLine.objects.get_or_create(skill=skill, name="The Quadratic Quest", assigned_class=math_class)
    problem, _ = Problem.objects.get_or_create(quest=quest, text="Factor x^2 + 5x + 6")
    step, _ = ScaffoldedStep.objects.get_or_create(problem=problem, skill=skill, step_order=1, defaults={'expected_regex': "(x+2)(x+3)", 'xp_reward': 50})
    
    return step

def run_tests():
    print("🚀 Starting Sprint 7 Gameplay Loop Tests...\n")
    client = Client()

    # 1. Setup Data
    step = setup_gameplay_test_data()

    # 2. Login as Student
    print("🔑 Student logging in to the mobile app...")
    resp = client.post('/api/v1/auth/login/', 
                       json.dumps({'username': 'gameplay_student', 'password': 'pass123'}),
                       content_type='application/json')
    student_token = resp.json().get('access')

    # 3. Student fetches their Quests
    print("\n📜 Fetching available Quests...")
    resp = client.get('/api/v1/quests/', HTTP_AUTHORIZATION=f'Bearer {student_token}')
    quests = resp.json()
    print(f"Found {len(quests)} Quest(s) assigned to this student!")
    if len(quests) > 0:
        print(f"Current Quest: {quests[0]['name']} (Skill: {quests[0]['skill_name']})")
        print(f"Problems: {len(quests[0]['problems'])}")

    # 4. Student gets stuck and asks the AI for a hint!
    print(f"\n🤔 Student is stuck on: \"{step.problem.text}\"")
    print("Asking the RAG Engine for a hint (Costs 2 XP)...")
    
    hint_payload = {"step_id": str(step.id)}
    resp = client.post('/rag/generate-hint/', 
                       json.dumps(hint_payload),
                       content_type='application/json',
                       HTTP_AUTHORIZATION=f'Bearer {student_token}')
                       
    if resp.status_code == 201:
        data = resp.json()
        print("\n✅ Hint Generated Successfully!")
        print("--------------------------------------------------")
        print(f"🤖 SINAG says:\n{data['hint_text']}")
        print("--------------------------------------------------")
        print(f"💰 XP Remaining: {data['current_xp']}")
    else:
        print(f"❌ Failed to generate hint: {resp.content}")
        
    print("\n🎉 Sprint 7 Gameplay Tests Complete!")

if __name__ == "__main__":
    run_tests()
