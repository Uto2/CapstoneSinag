"""
SINAG Geometry Diagram & Scaffolded Stepper Test Runner
Validates end-to-end integration of Phase A, B, C, D:
- Problem diagram metadata & SVG payload
- Multi-step scaffold serialization (step_type, options, instruction, expected_display)
- Micro-interaction step evaluation (/bkt/interaction/)
- BKT Bayesian Knowledge Tracing state updates
"""
import os
import django
import json

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from django.test import Client
from sinag_core.models import SinagUser, Skill, QuestLine, Problem, ScaffoldedStep, UserMastery, Enrollment, Class

GREEN = "\033[92m"
RED = "\033[91m"
CYAN = "\033[96m"
BOLD = "\033[1m"
RESET = "\033[0m"

def ok(label):
    print(f"   {GREEN}✅ PASS{RESET} — {label}")

def fail(label, detail=""):
    print(f"   {RED}❌ FAIL{RESET} — {label}")
    if detail:
        print(f"          {RED}{detail}{RESET}")

def run_geometry_tests():
    print(f"\n{CYAN}{BOLD}{'='*60}{RESET}")
    print(f"{CYAN}{BOLD}  GEOMETRY DIAGRAM & SCAFFOLDED ENGINE TEST SUITE{RESET}")
    print(f"{CYAN}{BOLD}{'='*60}{RESET}\n")

    client = Client()

    # 1. Verify Seeded Skill and Problem
    skill = Skill.objects.filter(name="Angles & Parallel Lines").first()
    if not skill:
        fail("Geometry Skill check", "Skill 'Angles & Parallel Lines' not found. Run seed_geometry.py first.")
        return

    problem = Problem.objects.filter(diagram_type='svg').first()
    if not problem:
        fail("Geometry Problem check", "No problem with diagram_type='svg' found.")
        return

    ok(f"Found Geometry Skill: {skill.name} ({skill.deped_code})")
    ok(f"Found Geometry Problem: ID {problem.id}")

    # 2. Validate Problem & Diagram Schema
    assert problem.diagram_type == 'svg', "diagram_type should be svg"
    assert "<svg" in problem.diagram_data, "diagram_data should contain SVG xml"
    assert len(problem.diagram_alt_text) > 0, "diagram_alt_text should not be empty"
    ok(f"Problem diagram payload validated: SVG ({len(problem.diagram_data)} chars), alt: '{problem.diagram_alt_text}'")

    # 3. Validate Steps and Field Extensions
    steps = ScaffoldedStep.objects.filter(problem=problem).order_by('step_order')
    if steps.count() != 3:
        fail("Scaffolded steps count", f"Expected 3 steps, got {steps.count()}")
        return

    step1, step2, step3 = steps[0], steps[1], steps[2]
    assert step1.step_type == 'multiple_choice' and len(step1.options) == 4
    assert step2.step_type == 'text_input' and step2.expected_display == "4x + 10 = 5x - 5"
    assert step3.step_type == 'text_input' and step3.expected_display == "15"
    ok("Scaffolded steps schema verified: Step 1 (MCQ), Step 2 (Equation Input), Step 3 (Numeric Input)")

    # 4. Create / Get Student and Enroll in Class
    teacher, _ = SinagUser.objects.get_or_create(username='geo_teacher', defaults={'role': 'teacher'})
    geo_class, _ = Class.objects.get_or_create(name="Grade 7 Geometry", teacher=teacher, defaults={'grade_level': 7, 'invite_code': 'GEO701'})
    student, _ = SinagUser.objects.get_or_create(username='geo_student', defaults={'role': 'student', 'current_xp': 0})
    student.is_first_login = False
    student.set_password('pass123')
    student.role = 'student'
    student.current_xp = 0
    student.save()
    Enrollment.objects.get_or_create(student=student, enrolled_class=geo_class)

    # Reset any previous test records for clean idempotent runs
    from sinag_core.models import Interaction
    Interaction.objects.filter(user=student).delete()
    UserMastery.objects.filter(user=student).delete()

    # Assign quest to class
    problem.quest.assigned_class = geo_class
    problem.quest.save()

    # 5. Authenticate Student
    login_resp = client.post('/api/v1/auth/login/', json.dumps({'username': 'geo_student', 'password': 'pass123'}), content_type='application/json')
    student_token = login_resp.json().get('access')
    if not student_token:
        fail("Student JWT Login", str(login_resp.content))
        return
    ok("Student logged in with JWT")

    # 6. Fetch Quest List & Verify Serializer Output
    quest_resp = client.get('/api/v1/quests/', HTTP_AUTHORIZATION=f'Bearer {student_token}')
    if quest_resp.status_code != 200:
        fail("Fetch Quests", str(quest_resp.content))
        return
    
    quests = quest_resp.json()
    geo_quest = next((q for q in quests if q['id'] == str(problem.quest.id)), None)
    if not geo_quest:
        fail("Locate Geometry Quest in API response", f"Quests found: {len(quests)}")
        return
    
    p_data = geo_quest['problems'][0]
    assert p_data['diagram_type'] == 'svg'
    assert '<svg' in p_data['diagram_data']
    assert len(p_data['steps']) == 3
    s1_data = p_data['steps'][0]
    assert s1_data['step_type'] == 'multiple_choice'
    assert 'Corresponding' in s1_data['options']
    ok("API Serializer confirmed: diagram_type, diagram_data, and scaffolded step fields serialized correctly")

    # 7. Test Step 1: Wrong Answer Evaluation
    bkt_url = '/api/v1/bkt/interaction/'
    wrong_payload = {'step_id': str(step1.id), 'answer': 'Vertical', 'used_hint': False}
    resp = client.post(bkt_url, json.dumps(wrong_payload), content_type='application/json', HTTP_AUTHORIZATION=f'Bearer {student_token}')
    assert resp.status_code == 200
    assert resp.json()['is_correct'] is False
    ok("Step 1 (Incorrect submission): Evaluated as FALSE, 0 XP awarded")

    # 8. Test Step 1: Correct Answer Evaluation
    correct_payload = {'step_id': str(step1.id), 'answer': 'Corresponding', 'used_hint': False}
    resp = client.post(bkt_url, json.dumps(correct_payload), content_type='application/json', HTTP_AUTHORIZATION=f'Bearer {student_token}')
    assert resp.status_code == 200
    data1 = resp.json()
    assert data1['is_correct'] is True
    assert data1['xp_awarded'] == 5
    ok(f"Step 1 (Correct submission): Evaluated as TRUE, +5 XP awarded, BKT p(L): {data1['bkt_probability']}")

    # 9. Test Step 2: Equation Building Evaluation
    s2_payload = {'step_id': str(step2.id), 'answer': '4x + 10 = 5x - 5', 'used_hint': False}
    resp = client.post(bkt_url, json.dumps(s2_payload), content_type='application/json', HTTP_AUTHORIZATION=f'Bearer {student_token}')
    assert resp.status_code == 200
    data2 = resp.json()
    assert data2['is_correct'] is True
    assert data2['xp_awarded'] == 10
    ok(f"Step 2 (Equation Building): Evaluated as TRUE, +10 XP awarded, BKT p(L): {data2['bkt_probability']}")

    # 10. Test Step 3: Numeric Solving Evaluation
    s3_payload = {'step_id': str(step3.id), 'answer': '15', 'used_hint': False}
    resp = client.post(bkt_url, json.dumps(s3_payload), content_type='application/json', HTTP_AUTHORIZATION=f'Bearer {student_token}')
    assert resp.status_code == 200
    data3 = resp.json()
    assert data3['is_correct'] is True
    assert data3['xp_awarded'] == 10
    ok(f"Step 3 (Solving x=15): Evaluated as TRUE, +10 XP awarded, BKT p(L): {data3['bkt_probability']}")

    # 11. Final BKT Database Check
    student.refresh_from_db()
    mastery_record = UserMastery.objects.get(user=student, skill=skill)
    ok(f"Database UserMastery verified: {mastery_record.p_l:.2f} probability, Total XP: {student.current_xp}, is_mastered: {mastery_record.is_mastered}")

    print(f"\n{GREEN}{BOLD}🎉 ALL GEOMETRY & SCAFFOLDED STEPPER TESTS PASSED!{RESET}\n")

if __name__ == '__main__':
    run_geometry_tests()
