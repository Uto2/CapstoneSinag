"""Read-only empirical evaluation of Bayesian Knowledge Tracing (BKT) predictive accuracy and mastery gains."""
import json
import math
from collections import defaultdict
from django.core.management.base import BaseCommand
from api.mastery import MASTERY_THRESHOLD
from bkt_engine.utils import effective_guess_probability, predict_correct_probability, update_bkt_probability
from sinag_core.models import Interaction


def compute_auc_roc(predictions, labels):
    """
    Compute exact AUC-ROC using the Mann-Whitney U / Wilcoxon rank-sum statistic with tie averaging.
    Returns None if all labels belong to a single class.
    """
    n = len(labels)
    if n == 0:
        return None
    n_pos = sum(1 for y in labels if y == 1)
    n_neg = n - n_pos
    if n_pos == 0 or n_neg == 0:
        return None

    paired = sorted(zip(predictions, labels), key=lambda item: item[0])
    ranks = [0.0] * n
    i = 0
    while i < n:
        j = i
        while j < n and paired[j][0] == paired[i][0]:
            j += 1
        avg_rank = (i + 1 + j) / 2.0
        for k in range(i, j):
            ranks[k] = avg_rank
        i = j

    sum_pos_ranks = sum(rank for rank, (_, y) in zip(ranks, paired) if y == 1)
    u_stat = sum_pos_ranks - (n_pos * (n_pos + 1)) / 2.0
    return round(u_stat / (n_pos * n_neg), 4)


def compute_brier_and_logloss(predictions, labels):
    if not labels:
        return {'brier_score': None, 'log_loss': None}
    n = len(labels)
    brier = sum((p - y) ** 2 for p, y in zip(predictions, labels)) / n
    logloss = -sum(
        y * math.log(max(1e-6, min(1 - 1e-6, p)))
        + (1 - y) * math.log(max(1e-6, min(1 - 1e-6, 1.0 - p)))
        for p, y in zip(predictions, labels)
    ) / n
    return {
        'brier_score': round(brier, 4),
        'log_loss': round(logloss, 4),
    }


def compute_calibration_bins(predictions, labels, num_bins=5):
    bins = []
    for idx in range(num_bins):
        low = idx / float(num_bins)
        high = (idx + 1) / float(num_bins)
        items = [
            (p, y)
            for p, y in zip(predictions, labels)
            if (low <= p < high) or (idx == num_bins - 1 and low <= p <= high)
        ]
        if items:
            mean_pred = round(sum(p for p, _ in items) / len(items), 4)
            emp_acc = round(sum(y for _, y in items) / len(items), 4)
            gap = round(abs(mean_pred - emp_acc), 4)
        else:
            mean_pred = emp_acc = gap = None
        bins.append({
            'range': f'[{low:.1f}, {high:.1f}{"]" if idx == num_bins - 1 else ")"}',
            'count': len(items),
            'mean_predicted': mean_pred,
            'empirical_accuracy': emp_acc,
            'calibration_gap': gap,
        })
    return bins


class Command(BaseCommand):
    help = 'Compute empirical BKT metrics (AUC-ROC, Brier Score, Log Loss, Calibration, and Mastery Gain) from recorded interactions.'

    def add_arguments(self, parser):
        parser.add_argument('--json', action='store_true', help='Output metrics as JSON.')
        parser.add_argument(
            '--include-legacy',
            action='store_true',
            help='Include legacy or unannotated interactions by reconstructing sequential BKT trajectories from P(L0)=0.50.',
        )

    def handle(self, *args, **options):
        base_qs = Interaction.objects.select_related('step__skill', 'user', 'attempt').order_by(
            'timestamp', 'occurred_at', 'submission_index', 'pk'
        )
        if options['include_legacy']:
            interactions = list(base_qs.filter(step__isnull=False))
        else:
            interactions = list(
                base_qs.filter(
                    mastery_eligible=True,
                    mastery_before__isnull=False,
                    mastery_after__isnull=False,
                )
            )

        predictions = []
        calibrated_predictions = []
        labels = []
        trajectories = defaultdict(list)
        step_type_counts = defaultdict(int)
        model_versions = defaultdict(int)
        invalid_counterfactual_formats = 0

        # Track sequential p_l for legacy reconstruction and step-type-aware counterfactuals
        baseline_p_l_state = {}
        calibrated_p_l_state = {}

        for row in interactions:
            params = row.mastery_parameters or {}
            model_versions[params.get('model_version', 'legacy-unversioned')] += 1
            p_t = float(params.get('p_t', 0.10))
            p_s = float(params.get('p_s', 0.10))
            p_g = float(params.get('p_g', 0.10))
            traj_key = (str(row.user_id), str(row.step.skill_id) if row.step_id else 'unknown')
            p_l_before = (
                float(row.mastery_before)
                if row.mastery_before is not None
                else baseline_p_l_state.get(traj_key, 0.50)
            )
            p_l_after = (
                float(row.mastery_after)
                if row.mastery_after is not None
                else update_bkt_probability(p_l_before, p_t, p_s, p_g, bool(row.is_correct))
            )
            baseline_p_l_state[traj_key] = p_l_after
            y = 1 if row.is_correct else 0

            snapshot = next((item for item in (row.attempt.content_snapshot if row.attempt else [])
                if str(item.get('id')) == str(row.step_id)), None)
            step_type = snapshot['step_type'] if snapshot else getattr(row.step, 'step_type', 'text_input')
            step_options = snapshot.get('options') if snapshot else getattr(row.step, 'options', [])
            step_type_counts[step_type] += 1

            pred = predict_correct_probability(p_l_before, p_s, p_g)
            predictions.append(pred)
            labels.append(y)

            cal_p_l = calibrated_p_l_state.get(traj_key, p_l_before)
            try:
                eff_p_g = effective_guess_probability(params.get('baseline_p_g', p_g), step_type=step_type, options=step_options)
            except ValueError:
                # Keep recorded-model evaluation usable for malformed legacy content.
                invalid_counterfactual_formats += 1
                eff_p_g = p_g
            cal_pred = predict_correct_probability(cal_p_l, p_s, eff_p_g)
            calibrated_predictions.append(cal_pred)
            calibrated_p_l_state[traj_key] = update_bkt_probability(cal_p_l, p_t, p_s, eff_p_g, bool(row.is_correct))

            trajectories[traj_key].append({
                'before': p_l_before,
                'after': p_l_after,
                'is_correct': bool(row.is_correct),
                'skill_name': row.step.skill.name if row.step_id and row.step.skill_id else 'Unknown',
            })

        baseline_scores = compute_brier_and_logloss(predictions, labels)
        calibrated_scores = compute_brier_and_logloss(calibrated_predictions, labels)
        auc_roc = compute_auc_roc(predictions, labels)
        calibrated_auc = compute_auc_roc(calibrated_predictions, labels)
        bins = compute_calibration_bins(predictions, labels)

        gains = []
        mastered_trajectories = 0
        for (_, _), steps in trajectories.items():
            initial_p_l = steps[0]['before']
            final_p_l = steps[-1]['after']
            gains.append(final_p_l - initial_p_l)
            if final_p_l >= MASTERY_THRESHOLD:
                mastered_trajectories += 1

        num_traj = len(trajectories)
        report = {
            'total_eligible_interactions': len(interactions),
            'unique_students': len({k[0] for k in trajectories}),
            'unique_skills': len({k[1] for k in trajectories}),
            'student_skill_trajectories': num_traj,
            'empirical_accuracy': round(sum(labels) / len(labels), 4) if labels else None,
            'baseline_bkt': {
                **baseline_scores,
                'auc_roc': auc_roc,
            },
            'step_type_calibrated_bkt': {
                **calibrated_scores,
                'auc_roc': calibrated_auc,
            },
            'step_type_distribution': dict(step_type_counts),
            'model_versions': dict(model_versions),
            'counterfactual_invalid_format_fallbacks': invalid_counterfactual_formats,
            'evaluation_note': 'baseline_bkt uses recorded effective parameters; step_type_calibrated_bkt is a heuristic counterfactual, not fitted calibration.',
            'calibration_bins': bins,
            'mastery_progression': {
                'mean_initial_p_l': round(sum(s[0]['before'] for s in trajectories.values()) / num_traj, 4) if num_traj else None,
                'mean_final_p_l': round(sum(s[-1]['after'] for s in trajectories.values()) / num_traj, 4) if num_traj else None,
                'mean_mastery_gain': round(sum(gains) / num_traj, 4) if num_traj else None,
                'mastery_attainment_rate': round(mastered_trajectories / num_traj, 4) if num_traj else None,
            },
            'read_only': True,
        }

        if options['json']:
            self.stdout.write(json.dumps(report, indent=2))
            return

        self.stdout.write('=== SINAG Empirical BKT Evaluation Report (Read-Only) ===')
        self.stdout.write(
            f"Eligible Interactions: {report['total_eligible_interactions']} | "
            f"Students: {report['unique_students']} | "
            f"Skills: {report['unique_skills']} | "
            f"Trajectories: {report['student_skill_trajectories']}"
        )
        self.stdout.write(
            f"Baseline BKT -> Brier Score: {report['baseline_bkt']['brier_score']}, "
            f"Log Loss: {report['baseline_bkt']['log_loss']}, "
            f"AUC-ROC: {report['baseline_bkt']['auc_roc']}"
        )
        self.stdout.write(
            f"Step-Type Calibrated BKT -> Brier Score: {report['step_type_calibrated_bkt']['brier_score']}, "
            f"Log Loss: {report['step_type_calibrated_bkt']['log_loss']}, "
            f"AUC-ROC: {report['step_type_calibrated_bkt']['auc_roc']}"
        )
        mp = report['mastery_progression']
        self.stdout.write(
            f"Mastery Progression -> Mean Initial P(L): {mp['mean_initial_p_l']}, "
            f"Mean Final P(L): {mp['mean_final_p_l']}, "
            f"Mean Gain: {mp['mean_mastery_gain']}, "
            f"Attainment Rate (>=0.95): {mp['mastery_attainment_rate']}"
        )
