import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from sinag_core.models import School, SinagUser, QuestLine, Skill, Problem
from django.contrib.auth.hashers import make_password
from django.core.management import call_command

print("🌱 Starting SINAG database seed...")

# 1. Seed School
school, created = School.objects.get_or_create(
    name='University of Cebu',
    school_code='UC',
    region='VII'
)
if created:
    print(f"✅ Created School: {school.name}")

# 2. Seed Admin User
if not SinagUser.objects.filter(username='admin').exists():
    SinagUser.objects.create(
        username='admin',
        password=make_password('admin123'),
        role='admin',
        is_superuser=True,
        is_staff=True,
        school=school
    )
    print("✅ Created Admin User (admin / admin123)")

# 3. Seed Basic Skill and QuestLine
skill, created = Skill.objects.get_or_create(
    name="Isolating Variables",
    description="Learn how to isolate X on one side of the equation.",
    grade_level="7",
    difficulty=1
)
if created:
    print(f"✅ Created Skill: {skill.name}")

quest, created = QuestLine.objects.get_or_create(
    title="Algebra Basics",
    description="The foundational quest for learning algebra.",
    required_grade_level="7"
)
if created:
    print(f"✅ Created QuestLine: {quest.title}")

# 4. Run Gamification Seeder
print("🎁 Running gamification seeder...")
call_command('seed_gamification')

print("🌟 Seeding Complete! You can now log into the dashboard.")
