import os
import django
from django.test import Client
import json

# Setup Django Environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from sinag_core.models import SinagUser, Skill, QuestLine, Problem, ScaffoldedStep

def setup_bkt_test_data():
    """Creates a dummy skill and problem to test the BKT engine."""
    print("📚 Creating dummy Math Skill and Problem...")
    
    # 1. Create a Skill
    skill, _ = Skill.objects.get_or_create(
        name="Addition of Fractions",
        defaults={'term_number': 1, 'grade_level': 7}
    )
    
    # 2. Create a QuestLine
    quest, _ = QuestLine.objects.get_or_create(
        skill=skill,
        name="Fraction Fundamentals"
    )
    
    # 3. Create a Problem
    problem, _ = Problem.objects.get_or_create(
        quest=quest,
        text="What is 1/2 + 1/4?"
    )
    
    # 4. Create a Scaffolded Step
    step, _ = ScaffoldedStep.objects.get_or_create(
        problem=problem,
        skill=skill,
        step_order=1,
        defaults={'expected_regex': "3/4", 'xp_reward': 20}
    )
    
    return step

def run_tests():
    print("🚀 Starting Sprint 5 BKT API Tests...\n")
    client = Client()

    # 1. Setup Student
    student, _ = SinagUser.objects.get_or_create(username='bkt_student', defaults={'role': 'student', 'current_xp': 0})
    if _: student.set_password('pass123'); student.save()

    # 2. Setup Math Data
    step = setup_bkt_test_data()

    # 3. Login as Student
    print("🔑 Logging in as Student...")
    resp = client.post('/api/v1/auth/login/', 
                       json.dumps({'username': 'bkt_student', 'password': 'pass123'}),
                       content_type='application/json')
    student_token = resp.json().get('access')

    # 4. Simulate the student answering the question correctly 5 times in a row!
    print(f"\n🧠 Simulating student practicing skill: {step.skill.name}")
    print("Starting Probability: 30.00% (Default)\n")
    
    for i in range(1, 6):
        print(f"--- Attempt {i} ---")
        resp = client.post('/api/v1/bkt/interaction/', 
                           json.dumps({'step_id': str(step.id), 'is_correct': True}),
                           content_type='application/json',
                           HTTP_AUTHORIZATION=f'Bearer {student_token}')
        
        if resp.status_code == 200:
            data = resp.json()
            prob = data['bkt_probability'] * 100
            print(f"Result: Correct! ✅")
            print(f"XP Gained: +{data['xp_awarded']} (Total: {data['current_xp']})")
            print(f"New Mastery Probability: {prob:.2f}%")
            
            if data['just_mastered']:
                print(f"🎉 CELEBRATION TRIGGERED! Student has mastered the skill!")
        else:
            print(f"❌ Error calling API: {resp.content}")
            break
        print("")

    print("🎉 Sprint 5 BKT Tests Complete!")

if __name__ == "__main__":
    run_tests()
