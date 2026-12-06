"""Summarize the disposable Card portrait probe without changing raw results."""
import argparse
import json
from pathlib import Path

def visible_omissions(snapshot):
    top = snapshot['offset']['y']
    bottom = top + snapshot['viewport']['height']
    return [i for i, row in enumerate(snapshot['rows'])
            if row['bottom'] > top and row['top'] < bottom and not row['show']]

def summarize(trials):
    rows = []
    for trial in trials:
        key = {k: trial[k] for k in ('count', 'trial', 'defer')}
        if 'blocked' in trial:
            rows.append({**key, 'blocked': trial['blocked']})
            continue
        for sample in trial['stages']:
            card, metrics = sample['snapshot'], sample['metrics']
            calls = card['returned']
            rows.append({
                **key, 'population': trial['population'], 'dpi': trial['dpi'],
                'stage': sample['stage'], 'offset': card['offset']['y'],
                'viewportHeight': card['viewport']['height'],
                'contentHeight': card['content']['height'],
                'cardsPerReturn': card['cards'] / calls if calls else None,
                'portraitsPerReturn': card['portraits'] / calls if calls else None,
                'entered': card['entered'], 'returned': calls,
                'timingsMs': card['timings'], 'visibleOmissions': visible_omissions(card),
                'desktopOneCorePercent': metrics['cpu']['oneCorePercent'],
                'privateMiB': metrics['privateMiB']['median'],
                'workingSetMiB': metrics['workingSetMiB']['median'],
                'foregroundFraction': metrics['activeFraction'],
                'hostActive': sample['hostActive'], 'nativeErrors': sample['errors'],
                'jumpOmissions': visible_omissions(trial['jump']),
            })
    return rows

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('results', type=Path)
    args = parser.parse_args()
    print(json.dumps(summarize(json.loads(args.results.read_text(encoding='utf-8'))), indent=2))
