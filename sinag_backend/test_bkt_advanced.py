import os
import django

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from django.contrib.auth.models import User
from bkt_engine.models import Skill, UserMastery
from bkt_engine.utils import process_student_interaction

def simulate_student(username, skill, answers_sequence, description):
    print(f"\n=======================================================")
    print(f" SIMULATING STUDENT: {username}")
    print(f" PROFILE: {description}")
    print(f"=======================================================\n")

    # Setup Student
    student, _ = User.objects.get_or_create(username=username, defaults={'email': f'{username}@example.com'})
    
    # Setup Mastery (Always start fresh at 30% prior knowledge)
    mastery, _ = UserMastery.objects.get_or_create(user=student, skill=skill)
    mastery.prior_knowledge = 0.3
    mastery.is_mastered = False
    mastery.save()

    print(f"Starting Probability of Mastery: 30.0%")
    print("-" * 50)

    for i, is_correct in enumerate(answers_sequence, 1):
        status = "✅ CORRECT  " if is_correct else "❌ INCORRECT"
        mastery = process_student_interaction(mastery, is_correct)
        
        prob_percentage = mastery.prior_knowledge * 100
        
        print(f"Question {i:02d} | Answer: {status} | New Mastery Probability: {prob_percentage:.1f}%")
        
        if mastery.is_mastered:
            print(f"\n🏆 MASTERY THRESHOLD REACHED AT QUESTION {i}! 🏆")
            break
            
    if not mastery.is_mastered:
        print("\n⚠️ Student completed the sequence without reaching mastery.")

def run_advanced_simulation():
    # Setup a common skill
    fractions_skill, _ = Skill.objects.get_or_create(name='Fractions', deped_code='FRAC-001')

    # Simulation 1: The Struggling Student
    # Gets almost everything wrong, maybe guesses one right.
    struggling_answers = [False, False, False, True, False, False, False, False, False, False]
    simulate_student('struggling_juan', fractions_skill, struggling_answers, "Consistently gets answers wrong, maybe guesses one right.")

    # Simulation 2: The Slow Learner
    # Starts off struggling, but slowly starts getting the hang of it.
    slow_answers = [False, False, True, False, True, True, False, True, True, True, True, True, True]
    simulate_student('slow_maria', fractions_skill, slow_answers, "Starts off failing, slowly learns, then gets a winning streak.")

    # Simulation 3: The Careless Prodigy
    # Gets them right, makes a careless mistake (slip), then gets back on track.
    prodigy_answers = [True, True, True, False, True, True]
    simulate_student('prodigy_alex', fractions_skill, prodigy_answers, "Gets answers right, makes one careless mistake, finishes strong.")


if __name__ == "__main__":
    run_advanced_simulation()
