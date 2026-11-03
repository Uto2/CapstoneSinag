"""D2 offline exact-match keys; hashes are obfuscation, not a secret channel."""
import hashlib
from .grading import normalize_answer, validated_pattern, literal_target, grade_answer
ITERATIONS = 20000


def answer_hash(answer, salt):
    return hashlib.pbkdf2_hmac('sha256', normalize_answer(answer).encode(), salt.encode(), ITERATIONS).hex()


def answer_key(row, salt):
    if row['step_type']=='widget':
        return {'algorithm':'pbkdf2-sha256','iterations':ITERATIONS,'salt':salt,'hashes':[],'nonmatch':'server_required'}
    _, tree = validated_pattern(row['expected_regex'])
    if row['step_type'] == 'multiple_choice':
        values = [v for v in row['options'] if grade_answer(row['expected_regex'],v,step_type=row['step_type'],options=row['options'])[0]]
    else:
        target = literal_target(tree)
        values = [target] if target and grade_answer(row['expected_regex'],target)[0] else []
    return {'algorithm':'pbkdf2-sha256','iterations':ITERATIONS,'salt':salt,
            'hashes':[answer_hash(v,salt) for v in values], 'nonmatch':'incorrect' if row['step_type']=='multiple_choice' else 'server_required'}
