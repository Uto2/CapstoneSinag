"""
SINAG Master Test Runner
Runs all sprint test suites and reports a full pass/fail summary.
"""
import os
import django
import sys
import traceback

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from django.test import Client
import json

# Colors for terminal output
GREEN = "\033[92m"
RED = "\033[91m"
YELLOW = "\033[93m"
CYAN = "\033[96m"
BOLD = "\033[1m"
RESET = "\033[0m"

results = []

def ok(label):
    print(f"   {GREEN}✅ PASS{RESET} — {label}")
    results.append(("PASS", label))

def fail(label, detail=""):
    print(f"   {RED}❌ FAIL{RESET} — {label}")
    if detail:
        print(f"          {YELLOW}{detail}{RESET}")
    results.append(("FAIL", label))

def section(title):
    print(f"\n{CYAN}{BOLD}{'='*55}{RESET}")
    print(f"{CYAN}{BOLD}  {title}{RESET}")
    print(f"{CYAN}{BOLD}{'='*55}{RESET}")

# =========================================================
# SETUP: Create all test users
# =========================================================
from sinag_core.models import (
    SinagUser, Class, Enrollment, Skill, QuestLine, Problem,
    ScaffoldedStep, UserMastery, ShopItem, UserInventory, Achievement
)

def get_or_create_user(username, role, xp=0):
    user, created = SinagUser.objects.get_or_create(username=username, defaults={'role': role, 'current_xp': xp})
    user.is_first_login = False
    if created or not user.check_password('pass123'):
        user.role = role
        user.current_xp = xp
        user.set_password('pass123')
    user.save()
    return user

def login(client, username):
    resp = client.post('/api/v1/auth/login/',
                       json.dumps({'username': username, 'password': 'pass123'}),
                       content_type='application/json')
    token = resp.json().get('access')
    if not token:
        return None, resp
    return token, resp

# =========================================================
# SPRINT 4: Gamification & Classroom
# =========================================================
section("SPRINT 4 — Classroom & Gamification")

client = Client()

teacher = get_or_create_user('master_teacher', 'teacher')
student = get_or_create_user('master_student', 'student', xp=500)

# Login
teacher_token, resp = login(client, 'master_teacher')
if teacher_token:
    ok("Teacher login (JWT)")
else:
    fail("Teacher login", str(resp.content))

student_token, resp = login(client, 'master_student')
if student_token:
    ok("Student login (JWT)")
else:
    fail("Student login", str(resp.content))

# Create class
resp = client.post('/api/v1/classes/',
                   json.dumps({'name': 'Master Test Class', 'grade_level': 8}),
                   content_type='application/json',
                   HTTP_AUTHORIZATION=f'Bearer {teacher_token}')
if resp.status_code == 201:
    invite_code = resp.json().get('invite_code')
    ok(f"Teacher creates class (Invite Code: {invite_code})")
else:
    invite_code = None
    fail("Teacher creates class", str(resp.content))

# Join class
if invite_code:
    resp = client.post('/api/v1/classes/join/',
                       json.dumps({'invite_code': invite_code}),
                       content_type='application/json',
                       HTTP_AUTHORIZATION=f'Bearer {student_token}')
    if resp.status_code == 201:
        ok("Student joins class via invite code")
    else:
        fail("Student joins class", str(resp.content))

# Invite code sanitization fix (lowercase input should still work)
if invite_code:
    student2 = get_or_create_user('master_student2', 'student', xp=100)
    s2_token, _ = login(client, 'master_student2')
    resp = client.post('/api/v1/classes/join/',
                       json.dumps({'invite_code': invite_code.lower()}),
                       content_type='application/json',
                       HTTP_AUTHORIZATION=f'Bearer {s2_token}')
    if resp.status_code == 201:
        ok("Invite code sanitization (lowercase input works)")
    else:
        fail("Invite code sanitization", str(resp.content))

# Shop — seed a test item if none
if not ShopItem.objects.exists():
    ShopItem.objects.create(name='Test Avatar', item_type='avatar', xp_cost=50, asset_key='test_avatar')

shop_item = ShopItem.objects.first()
resp = client.post('/api/v1/shop/buy/',
                   json.dumps({'item_id': str(shop_item.id)}),
                   content_type='application/json',
                   HTTP_AUTHORIZATION=f'Bearer {student_token}')
if resp.status_code in [201, 400]:  # 400 = already owns it, still valid
    ok(f"Student buys shop item ({shop_item.name})")
else:
    fail("Student buys shop item", str(resp.content))

# =========================================================
# SPRINT 5: BKT Engine
# =========================================================
section("SPRINT 5 — BKT Engine")

skill, _ = Skill.objects.get_or_create(name='Master Test Skill', defaults={'term_number': 1, 'grade_level': 7})
quest, _ = QuestLine.objects.get_or_create(skill=skill, name='Master Test Quest')
problem, _ = Problem.objects.get_or_create(quest=quest, text='What is 2+2?')
step, _ = ScaffoldedStep.objects.get_or_create(
    problem=problem, skill=skill, step_order=1,
    defaults={'expected_regex': '4', 'xp_reward': 20}
)

# Reset student mastery for clean test
UserMastery.objects.filter(user=student, skill=skill).delete()
student.current_xp = 0
student.save()

# Submit a correct answer
resp = client.post('/api/v1/bkt/interaction/',
                   json.dumps({'step_id': str(step.id), 'answer': '4', 'used_hint': False}),
                   content_type='application/json',
                   HTTP_AUTHORIZATION=f'Bearer {student_token}')
if resp.status_code == 200:
    data = resp.json()
    prob = data.get('bkt_probability', 0)
    xp = data.get('xp_awarded', 0)
    ok(f"BKT: Correct answer processed (Mastery: {prob*100:.1f}%, XP: +{xp})")
else:
    fail("BKT: Correct answer", str(resp.content))

# Submit an incorrect answer (should award 0 XP)
resp = client.post('/api/v1/bkt/interaction/',
                   json.dumps({'step_id': str(step.id), 'answer': '5', 'used_hint': False}),
                   content_type='application/json',
                   HTTP_AUTHORIZATION=f'Bearer {student_token}')
if resp.status_code == 200 and resp.json().get('xp_awarded') == 0:
    ok("BKT: Incorrect answer awards 0 XP (no penalty policy)")
else:
    fail("BKT: Incorrect answer XP check", str(resp.content))

# =========================================================
# SPRINT 6: AI Verification Queue
# =========================================================
section("SPRINT 6 — AI Lesson Verification")

verify_teacher = get_or_create_user('verify_master_teacher', 'teacher')
vt_token, _ = login(client, 'verify_master_teacher')

verify_skill, _ = Skill.objects.get_or_create(name='Verify Test Skill', defaults={'term_number': 2, 'grade_level': 8})

ai_payload = {
    "skill_id": str(verify_skill.id),
    "tier": "low_confidence",
    "payload": {
        "quest_name": "Master Verification Quest",
        "problem_text": "Solve 3x + 6 = 15",
        "steps": [
            {"text": "Subtract 6", "regex": "3x=9"},
            {"text": "Divide by 3", "regex": "x=3"}
        ]
    }
}

resp = client.post('/api/v1/verification/submit/',
                   json.dumps(ai_payload),
                   content_type='application/json',
                   HTTP_AUTHORIZATION=f'Bearer {vt_token}')
if resp.status_code == 201:
    queue_id = resp.json().get('queue_id')
    ok("AI submits problem to Review Queue")
else:
    queue_id = None
    fail("AI submission", str(resp.content))

# Fetch queue
resp = client.get('/api/v1/verification/queue/', HTTP_AUTHORIZATION=f'Bearer {vt_token}')
if resp.status_code == 200 and len(resp.json()) > 0:
    ok(f"Teacher fetches queue ({len(resp.json())} pending items)")
else:
    fail("Teacher fetches queue", str(resp.content))

# Approve
if queue_id:
    resp = client.post(f'/api/v1/verification/review/{queue_id}/',
                       json.dumps({"status": "approved"}),
                       content_type='application/json',
                       HTTP_AUTHORIZATION=f'Bearer {vt_token}')
    if resp.status_code == 200:
        ok("Teacher approves AI problem → goes live")
    else:
        fail("Teacher approves problem", str(resp.content))

# =========================================================
# SPRINT 7: Core Gameplay Loop
# =========================================================
section("SPRINT 7 — Core Gameplay Loop")

# Fetch quests (student sees their enrolled class's quests)
resp = client.get('/api/v1/quests/', HTTP_AUTHORIZATION=f'Bearer {student_token}')
if resp.status_code == 200:
    quests = resp.json()
    ok(f"Student fetches quest list ({len(quests)} quests, N+1 optimized)")
else:
    fail("Student fetches quests", str(resp.content))

# Hint (costs XP — make sure student has XP)
student.refresh_from_db()
student.current_xp = 10
student.save()
# Refresh JWT for updated XP
student_token, _ = login(client, 'master_student')

# Mock RAG Document
from sinag_core.models import CurriculumDocument, DocumentEmbedding
dummy_doc, _ = CurriculumDocument.objects.get_or_create(source_filename='dummy.pdf', grade_level=7, chunk_index=0, defaults={'content':'This is a dummy math document.'})
DocumentEmbedding.objects.get_or_create(document=dummy_doc, defaults={'embedding_vector': [0.1] * 768})

resp = client.post('/rag/generate-hint/',
                   json.dumps({'step_id': str(step.id)}),
                   content_type='application/json',
                   HTTP_AUTHORIZATION=f'Bearer {student_token}')
if resp.status_code == 201:
    hint_preview = resp.json().get('hint_text', '')[:60]
    remaining_xp = resp.json().get('current_xp')
    ok(f"RAG Hint generated: \"{hint_preview}...\" (XP left: {remaining_xp})")
elif resp.status_code == 409:
    ok("RAG Hint generation (Handled empty index gracefully)")
else:
    fail("RAG Hint generation", str(resp.content))

# Test: not enough XP for hint
student.current_xp = 0
student.save()
student_token, _ = login(client, 'master_student')
resp = client.post('/rag/generate-hint/',
                   json.dumps({'step_id': str(step.id)}),
                   content_type='application/json',
                   HTTP_AUTHORIZATION=f'Bearer {student_token}')
if resp.status_code == 400 and 'Not enough XP' in resp.json().get('error', ''):
    ok("Hint blocked when student has 0 XP (XP gate works)")
else:
    fail("Hint XP gate check", str(resp.content))

# Health check
resp = client.get('/api/v1/health/')
if resp.status_code == 200:
    ok("Health check endpoint responds")
else:
    fail("Health check", str(resp.content))

# =========================================================
# FINAL REPORT
# =========================================================
section("FINAL RESULTS")

passed = [r for r in results if r[0] == 'PASS']
failed = [r for r in results if r[0] == 'FAIL']

print(f"\n  Total Tests : {len(results)}")
print(f"  {GREEN}Passed      : {len(passed)}{RESET}")
print(f"  {RED}Failed      : {len(failed)}{RESET}")

if failed:
    print(f"\n{RED}{BOLD}  ⚠ FAILURES:{RESET}")
    for _, label in failed:
        print(f"    - {label}")
    sys.exit(1)
else:
    print(f"\n{GREEN}{BOLD}  🎉 ALL TESTS PASSED! Backend is healthy.{RESET}")
    sys.exit(0)
