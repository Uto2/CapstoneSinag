import os
import django
from django.test import Client
import json

# Setup Django Environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from sinag_core.models import SinagUser, Class, Enrollment, ShopItem, UserInventory

def run_tests():
    print("🚀 Starting Sprint 4 API Tests...\n")
    client = Client()

    # 1. Create Test Users (Teacher and Student)
    print("👤 Setting up test users...")
    teacher, _ = SinagUser.objects.get_or_create(username='test_teacher', defaults={'role': 'teacher'})
    if _: teacher.set_password('pass123'); teacher.save()
    
    student, _ = SinagUser.objects.get_or_create(username='test_student', defaults={'role': 'student'})
    if _: student.set_password('pass123'); student.save()

    # 2. Login as Teacher
    print("🔑 Logging in as Teacher...")
    resp = client.post('/api/v1/auth/login/', 
                       json.dumps({'username': 'test_teacher', 'password': 'pass123'}),
                       content_type='application/json')
    if resp.status_code != 200:
        print(f"   ❌ Login Failed: {resp.content}")
        return
    teacher_token = resp.json().get('access')

    # 3. Create a Class (Auto-generates invite code)
    print("🏫 Teacher creating a new class...")
    resp = client.post('/api/v1/classes/', 
                       json.dumps({'name': 'Math 101', 'grade_level': 7}),
                       content_type='application/json',
                       HTTP_AUTHORIZATION=f'Bearer {teacher_token}')
    
    if resp.status_code == 201:
        class_data = resp.json()
        invite_code = class_data['invite_code']
        print(f"   ✅ Class created! Invite Code: {invite_code}")
    else:
        print(f"   ❌ Failed to create class: {resp.content}")
        return

    # 4. Login as Student
    print("\n🔑 Logging in as Student...")
    resp = client.post('/api/v1/auth/login/', 
                       json.dumps({'username': 'test_student', 'password': 'pass123'}),
                       content_type='application/json')
    if resp.status_code != 200:
        print(f"   ❌ Login Failed: {resp.content}")
        return
    student_token = resp.json().get('access')

    # 5. Student Joins Class
    print(f"🧑‍🎓 Student attempting to join class with code: {invite_code}...")
    resp = client.post('/api/v1/classes/join/', 
                       json.dumps({'invite_code': invite_code}),
                       content_type='application/json',
                       HTTP_AUTHORIZATION=f'Bearer {student_token}')
    
    if resp.status_code == 201:
        print(f"   ✅ {resp.json()['message']}")
    else:
        print(f"   ❌ Failed to join class: {resp.content}")

    # 6. Student Buys a Shop Item
    print("\n🛒 Student attempting to buy an item from the shop...")
    shop_item = ShopItem.objects.first()
    if not shop_item:
        print("   ⚠️ No shop items in database. Did you run the seed_gamification script?")
    else:
        resp = client.post('/api/v1/shop/buy/', 
                           json.dumps({'item_id': str(shop_item.id)}),
                           content_type='application/json',
                           HTTP_AUTHORIZATION=f'Bearer {student_token}')
        if resp.status_code == 201:
            print(f"   ✅ {resp.json()['message']}")
        else:
            print(f"   ❌ Failed to buy item: {resp.content}")

    print("\n🎉 Sprint 4 Tests Complete!")

if __name__ == "__main__":
    # Clean up old test data to ensure a fresh run
    Class.objects.filter(name='Math 101').delete()
    UserInventory.objects.filter(user__username='test_student').delete()
    run_tests()
