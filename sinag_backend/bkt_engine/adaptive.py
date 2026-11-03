"""Pure, JSON-compatible adaptive state machine (no ORM, clocks or global RNG)."""
from copy import deepcopy
import hashlib
from .tiers import TIERS

MACHINE_VERSION = 'adaptive-machine-v1'


def configuration(config=None):
    c = {'min_items': 4, 'max_items': 12, 'promote_streak': {'easy': 3, 'medium': 2},
         'demote_window': 3, 'require_hard_for_fast_track': True}
    c.update(config or {})
    if any(type(c[k]) is not int for k in ('min_items', 'max_items', 'demote_window')):
        raise ValueError('Adaptive limits must be integers.')
    if not 4 <= c['min_items'] <= c['max_items'] <= 100 or c['demote_window'] != 3:
        raise ValueError('Invalid adaptive limits; D4 minimum is four.')
    if c.get('start_tier') not in (None, *TIERS) or c['require_hard_for_fast_track'] is not True:
        raise ValueError('Strict D4 requires Hard evidence.')
    if not isinstance(c['promote_streak'], dict) or any(type(c['promote_streak'].get(t)) is not int or c['promote_streak'][t] < 1 for t in TIERS[:2]):
        raise ValueError('Invalid promotion thresholds.')
    if 'time_limit_seconds' in c and (type(c['time_limit_seconds']) is not int or not 60 <= c['time_limit_seconds'] <= 86400):
        raise ValueError('Invalid adaptive deadline.')
    return c


def place(p_l=None, teacher_start_tier=None, previous_tier=None):
    tier = teacher_start_tier or ('easy' if p_l is None or p_l < .5 else 'medium' if p_l < .8 else 'hard')
    if tier not in TIERS or previous_tier not in (None, *TIERS):
        raise ValueError('Invalid tier.')
    return TIERS[min(TIERS.index(tier), TIERS.index(previous_tier))] if previous_tier else tier


def initial_state(tier='easy'):
    return dict(machine_version=MACHINE_VERSION, tier=tier, streak=0, recent=[], scaffold_mode=False,
        served_problem_ids=[], families_seen=[], eligible_families=[], eligible_observations=0,
        hard_independent_correct=0, served_direct=0, last_correct=False, exhausted_scaffolds=0,
        selection_mismatch=0, tier_path=[tier], terminal_reason='')


def seed_digest(attempt_id, served_count):
    return hashlib.sha256((str(attempt_id) + str(served_count)).encode('utf-8')).hexdigest()


def tie_index(attempt_id, served_count, count):
    # xorshift32, seed first four SHA256 bytes big endian; sorted IDs; modulo N.
    x = int(seed_digest(attempt_id, served_count)[:8], 16) or 0x6D2B79F5
    x ^= (x << 13) & 0xffffffff
    x ^= x >> 17
    x ^= (x << 5) & 0xffffffff
    return (x & 0xffffffff) % count


def select_next(pool, state, micro_scores, attempt_id, exposed_families=()):
    seen = set(state['served_problem_ids']); families = set(state['families_seen']) | set(exposed_families)
    candidates = [p for p in pool if p['id'] not in seen and p['family_id'] not in families]
    if not candidates: return None
    rank = TIERS.index(state['tier'])
    tiers = sorted(TIERS, key=lambda t: (abs(TIERS.index(t)-rank), TIERS.index(t)))
    for tier in tiers:
        options = [p for p in candidates if p['tier'] == tier]
        if options: break
    low = min(micro_scores.get(p['micro_skill_id'], .3) for p in options)
    tied = sorted((p for p in options if micro_scores.get(p['micro_skill_id'], .3) == low), key=lambda p: p['id'])
    return deepcopy(tied[tie_index(attempt_id, state['served_direct'], len(tied))])


def fast_track_gate(p_l, eligible_observations, hard_independent_correct, distinct_families,
                    last_correct, served_direct, **_):
    return (p_l >= .95 and eligible_observations >= 4 and hard_independent_correct >= 1
            and distinct_families >= 2 and last_correct and served_direct >= 4)


def apply_outcome(state, *, correct, independent=False, direct=True, tier=None, family_id='',
                  problem_id='', scaffold_exhausted=False, config=None):
    s = deepcopy(state); c = configuration(config)
    if s['terminal_reason']: return s
    if scaffold_exhausted: s['exhausted_scaffolds'] += 1
    if direct:
        observed_tier = tier or s['tier']
        s['served_direct'] += 1; s['last_correct'] = bool(correct)
        if problem_id not in s['served_problem_ids']: s['served_problem_ids'].append(problem_id)
        if family_id not in s['families_seen']: s['families_seen'].append(family_id)
        if independent:
            s['eligible_observations'] += 1
            if family_id not in s['eligible_families']: s['eligible_families'].append(family_id)
            if correct and observed_tier == 'hard': s['hard_independent_correct'] += 1
        if observed_tier != s['tier']:
            s['tier'] = observed_tier; s['recent'] = []; s['streak'] = 0
        s['recent'] = (s['recent'] + [bool(correct)])[-3:]
        s['streak'] = s['streak'] + 1 if independent and correct else 0
        if independent and correct: s['scaffold_mode'] = False
        if s['recent'].count(False) >= 2:
            s['tier'] = TIERS[max(0, TIERS.index(s['tier'])-1)]
            s['scaffold_mode'] = True; s['streak'] = 0; s['recent'] = []
        elif s['tier'] != 'hard' and s['streak'] >= c['promote_streak'][s['tier']]:
            s['tier'] = TIERS[TIERS.index(s['tier'])+1]; s['streak'] = 0; s['recent'] = []
        if s['tier_path'][-1] != s['tier']: s['tier_path'].append(s['tier'])
    return s


def is_terminal(state, p_l, *, exhausted=False, expired=False, config=None):
    c = configuration(config)
    if state['terminal_reason']: return state['terminal_reason']
    if expired: return 'time_expired'
    if state['tier'] == 'easy' and state['scaffold_mode'] and state['exhausted_scaffolds'] >= 2: return 'struggle_handoff'
    if state['served_direct'] >= c['min_items'] and fast_track_gate(p_l, state['eligible_observations'], state['hard_independent_correct'], len(state['eligible_families']), state['last_correct'], state['served_direct']): return 'fast_track'
    if state['served_direct'] >= c['max_items']: return 'max_items'
    # Exhaustion below minimum is a non-mastery ending, never an invented item.
    if exhausted: return 'pool_exhausted'
    return ''
