#!/usr/bin/env python3
"""Score destination scenarios, preserving missing evidence as uncertainty bounds."""
import argparse
import json
from pathlib import Path

WEIGHTS = {'cost': 12, 'usable_time': 10, 'style': 10, 'weather': 25, 'leave': 5, 'event': 25, 'novelty': 8, 'execution': 5}
MODEL_VERSION = '2.0'

def clamp(x):
    return max(0.0, min(100.0, x))

def evaluate(candidate, budget):
    values = candidate.get('inputs', {})
    for key, value in values.items():
        if value is not None and (not isinstance(value, (int, float)) or isinstance(value, bool) or not __import__('math').isfinite(value) or value < 0):
            raise ValueError(f'{key} must be a finite non-negative number or null')
    if budget <= 0:
        raise ValueError('budget must be positive')
    scores = {}
    total = values.get('additional_total_krw')
    # Budget is a declared preference anchor, not the cheapest sampled fare.
    scores['cost'] = None if total is None else clamp(100 - 50 * total / budget)
    usable, available = values.get('usable_hours'), values.get('available_hours')
    if usable is not None and available is not None and not 0 <= usable <= available:
        raise ValueError('usable_hours must be between 0 and available_hours')
    scores['usable_time'] = None if usable is None or not available else 100 * usable / available
    for key in ('style', 'weather', 'event', 'execution'):
        rating = values.get(key + '_rating')
        if rating is not None and not 0 <= rating <= 5:
            raise ValueError(key + '_rating must be 0..5')
        scores[key] = None if rating is None else rating * 20
    leave, days = values.get('leave_days'), values.get('destination_days')
    scores['leave'] = None if leave is None or not days else clamp(100 * (1 - leave / days))
    unique, planned = values.get('new_signature_activities'), values.get('signature_activities')
    if unique is not None and planned is not None and unique > planned:
        raise ValueError('new signature activities cannot exceed total')
    scores['novelty'] = None if unique is None or not planned else 100 * unique / planned
    gates = {k: candidate.get('constraints', {}).get(k) for k in ('booked_legs_compatible', 'return_deadline_met', 'leave_cap_met')}
    if any(v not in (True, False, None) for v in gates.values()):
        raise ValueError('constraints must be true, false, or null')
    blocked = [k for k, v in gates.items() if v is False]
    unresolved = [k for k, v in gates.items() if v is None]
    covered = sum(WEIGHTS[k] for k, score in scores.items() if score is not None)
    lower = sum(WEIGHTS[k] * score / 100 for k, score in scores.items() if score is not None)
    return {'id': candidate['id'], 'window': candidate['window'], 'scores': scores,
            'coverage_percent': covered, 'known_weighted_points': round(lower, 2),
            'possible_total_range': [round(lower, 2), round(lower + 100 - covered, 2)],
            'provisional_known_score': round(lower * 100 / covered, 2) if covered else None,
            'blocked_constraints': blocked, 'unresolved_constraints': unresolved,
            'status': 'excluded' if blocked else ('complete' if covered == 100 and not unresolved else 'unranked_missing_evidence')}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    config = json.loads(args.input.read_text())
    budget = config['budget_anchor_krw']
    if budget <= 0:
        raise ValueError('budget_anchor_krw must be positive')
    result = {'model_version': MODEL_VERSION, 'weights': WEIGHTS, 'budget_anchor_krw': budget,
              'results': [evaluate(c, budget) for c in config['candidates']]}
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    for item in result['results']:
        print(item['id'], 'coverage=', item['coverage_percent'], 'range=', item['possible_total_range'])

if __name__ == '__main__':
    main()
