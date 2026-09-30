import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from sinag_core.models import (
    Skill, QuestLine, Problem, ScaffoldedStep,
    LessonModule, LessonItem, Class, Enrollment, SinagUser
)

print("🌱 Seeding Geometry Module & Quests...")

# 1. Skill
skill, _ = Skill.objects.get_or_create(
    name="Angles & Parallel Lines",
    defaults={'deped_code': 'M7GE-IIIa-1', 'term_number': 3, 'grade_level': 7}
)
print(f"Skill: {skill.name} ({skill.deped_code})")

# 2. Quest
quest, _ = QuestLine.objects.get_or_create(
    skill=skill,
    name="Transversal & Corresponding Angles"
)
print(f"Quest: {quest.name}")

# 3. Vector SVG Diagram
sample_svg = """<svg viewBox="0 0 320 220" xmlns="http://www.w3.org/2000/svg">
  <!-- Background panel -->
  <rect x="0" y="0" width="320" height="220" rx="12" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2" />
  
  <!-- Parallel Lines L1 and L2 -->
  <line x1="30" y1="70" x2="290" y2="70" stroke="#0061a5" stroke-width="3" />
  <!-- Arrowheads for L1 -->
  <polygon points="30,70 40,65 40,75" fill="#0061a5" />
  <polygon points="290,70 280,65 280,75" fill="#0061a5" />
  <text x="45" y="60" fill="#0061a5" font-family="serif" font-style="italic" font-weight="bold">L1</text>
  
  <line x1="30" y1="150" x2="290" y2="150" stroke="#0061a5" stroke-width="3" />
  <!-- Arrowheads for L2 -->
  <polygon points="30,150 40,145 40,155" fill="#0061a5" />
  <polygon points="290,150 280,145 280,155" fill="#0061a5" />
  <text x="45" y="140" fill="#0061a5" font-family="serif" font-style="italic" font-weight="bold">L2</text>
  
  <!-- Parallel markers (arrows on the lines) -->
  <path d="M 250 65 L 260 70 L 250 75" fill="none" stroke="#0061a5" stroke-width="2" stroke-linejoin="round" />
  <path d="M 250 145 L 260 150 L 250 155" fill="none" stroke="#0061a5" stroke-width="2" stroke-linejoin="round" />

  <!-- Transversal Line T -->
  <line x1="120" y1="20" x2="200" y2="200" stroke="#dc2626" stroke-width="3" />
  <!-- Arrowheads for T (approximated rotation) -->
  <polygon points="120,20 128,28 116,33" fill="#dc2626" />
  <polygon points="200,200 192,192 204,187" fill="#dc2626" />
  <text x="135" y="30" fill="#dc2626" font-family="serif" font-style="italic" font-weight="bold">t</text>

  <!-- Angle Arcs -->
  <!-- Angle 1 (Top right of intersection 1) -->
  <path d="M 166 70 A 25 25 0 0 0 151 36" fill="#0061a5" fill-opacity="0.1" stroke="#0061a5" stroke-width="2" />
  <!-- Angle 2 (Top right of intersection 2) -->
  <path d="M 201 150 A 25 25 0 0 0 186 116" fill="#0061a5" fill-opacity="0.1" stroke="#0061a5" stroke-width="2" />

  <!-- Angle Labels -->
  <text x="168" y="55" fill="#0f172a" font-family="sans-serif" font-weight="bold" font-size="14">∠1</text>
  <text x="203" y="135" fill="#0f172a" font-family="sans-serif" font-weight="bold" font-size="14">∠2</text>
</svg>"""

# 4. Problem
problem = Problem.objects.filter(quest=quest).first()
if not problem:
    problem = Problem.objects.create(
        quest=quest,
        text="In the figure, the two horizontal lines are parallel. If m∠1 = 4x + 10 and m∠2 = 5x - 5, find the value of x.",
        is_generated=False,
        diagram_type='svg',
        diagram_data=sample_svg,
        diagram_alt_text="Two parallel lines cut by a transversal, indicating corresponding angles."
    )
    print(f"Created Problem: ID {problem.id}")
else:
    problem.diagram_type = 'svg'
    problem.diagram_data = sample_svg
    problem.diagram_alt_text = "Two parallel lines cut by a transversal, indicating corresponding angles."
    problem.save()
    print(f"Updated Problem: ID {problem.id}")

# 5. Scaffolded Steps
if ScaffoldedStep.objects.filter(problem=problem).count() == 0:
    # Step 1: Conceptual
    ScaffoldedStep.objects.create(
        problem=problem,
        skill=skill,
        step_order=1,
        expected_regex="Corresponding",
        xp_reward=5,
        instruction="What is the geometric relationship between ∠1 and ∠2?",
        step_type="multiple_choice",
        options=["Alternate Interior", "Corresponding", "Linear Pair", "Vertical"],
        expected_display="Corresponding"
    )

    # Step 2: Equation Building
    ScaffoldedStep.objects.create(
        problem=problem,
        skill=skill,
        step_order=2,
        expected_regex=r"4x\s*\+\s*10\s*=\s*5x\s*-\s*5",
        xp_reward=10,
        instruction="Set up the algebraic equation since corresponding angles are congruent.",
        step_type="text_input",
        expected_display="4x + 10 = 5x - 5"
    )

    # Step 3: Solving
    ScaffoldedStep.objects.create(
        problem=problem,
        skill=skill,
        step_order=3,
        expected_regex="15",
        xp_reward=10,
        instruction="Solve for x.",
        step_type="text_input",
        expected_display="15"
    )
    print("Created 3 Scaffolded Steps.")
else:
    print(f"Scaffolded Steps already present ({ScaffoldedStep.objects.filter(problem=problem).count()} steps).")

# 6. Attach to LessonModule and LessonItem across Active Classes
# Ensure students like LRN-123 and geo_student see it immediately in Home, Skill Tree, and Library!
classes_to_link = list(Class.objects.filter(name__in=["Charity", "Grade 7 Geometry"]))

# If no Charity class exists, link to all classes with enrolled students
if not classes_to_link:
    classes_to_link = [e.enrolled_class for e in Enrollment.objects.select_related('enrolled_class').all()]

for target_class in classes_to_link:
    # Create or update Module
    module, mod_created = LessonModule.objects.get_or_create(
        class_ref=target_class,
        title="Angles & Parallel Lines",
        defaults={
            'skill': skill,
            'description': "Master transversals, corresponding angles, and geometric equations with interactive diagrams.",
            'order': 1,
            'is_published': True,
        }
    )
    if not mod_created:
        module.is_published = True
        module.save()

    # Create or update LessonItem (Activity)
    item, item_created = LessonItem.objects.get_or_create(
        module=module,
        title="Transversal & Corresponding Angles",
        defaults={
            'type': 'activity',
            'status': 'published',
            'quest': quest,
            'order': 1
        }
    )
    if not item_created:
        item.status = 'published'
        item.quest = quest
        item.save()

    print(f"✅ Published Module '{module.title}' & Activity '{item.title}' in Class '{target_class.name}'!")

# 7. Make sure LRN-123 and geo_student are enrolled in Charity & Grade 7 Geometry
charity_class = Class.objects.filter(name="Charity").first()
for username in ["LRN-123", "geo_student"]:
    user = SinagUser.objects.filter(username=username).first()
    if user and charity_class:
        Enrollment.objects.get_or_create(student=user, enrolled_class=charity_class)
        user.is_first_login = False
        user.save()
        print(f"Enrolled student '{username}' in class '{charity_class.name}' (is_first_login=False)")

print("\n🎉 Seeding complete! The module & activity are now live and visible in the mobile app!")
