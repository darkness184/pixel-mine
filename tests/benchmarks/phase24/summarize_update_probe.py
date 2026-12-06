"""Normalize Task 24C native samples while preserving attribution limits."""
import argparse
import json
from pathlib import Path

def summarize(rows):
    for record in rows:
        if 'blocked' in record:
            yield record
            continue
        data = record['updates']
        metrics = record['metrics']
        seconds = metrics['elapsedSeconds']
        mine_requests = sum(count for source, count in data['requests'].items()
                            if source.startswith('mine:'))
        yield {
            **{key: record[key] for key in ('variant','count','trial','population','view','dpi',
                                            'nativeAgents','actors','visibleActors','active','capture','errors')},
            'foregroundFraction': metrics['activeFraction'],
            'sampleSeconds': seconds,
            'mineRequests': mine_requests,
            'mineRequestsPerNominalSecond': mine_requests / seconds,
            'rendersPerNominalSecond': data['returned'] / seconds,
            'changedAnimationRendersPerNominalSecond': data['frameChanges'] / seconds,
            'entered': data['entered'],
            'returned': data['returned'],
            'terminalModelRecords': data['modelReads'],
            'effectSyncs': data['fxSync'],
            'cpuOneCorePercent': metrics['cpu']['oneCorePercent'],
            'privateMiB': metrics['privateMiB']['median'],
            'workingSetMiB': metrics['workingSetMiB']['median'],
            'returnedTimingMs': data['timings'],
        }

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('input',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    with args.output.open('x',encoding='utf-8',newline='\n') as f:
        json.dump(list(summarize(json.loads(args.input.read_text(encoding='utf-8')))),f,indent=2)
        f.write('\n')
