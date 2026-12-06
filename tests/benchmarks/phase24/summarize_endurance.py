"""Summarize Task 24E time series without replacing or filtering raw records."""
import argparse
import csv
import json
import statistics
from pathlib import Path

median = statistics.median

def span(rows, field):
    first = median(row['metrics'][field]['median'] for row in rows[:5])
    last = median(row['metrics'][field]['median'] for row in rows[-5:])
    slopes = [(b['metrics'][field]['median']-a['metrics'][field]['median'])
              / ((b['elapsed']-a['elapsed'])/60)
              for i,a in enumerate(rows) for b in rows[i+1:] if b['elapsed']>a['elapsed']]
    return {'firstFiveMedian':first,'lastFiveMedian':last,'delta':last-first,
            'theilSenMiBPerMinute':median(slopes) if slopes else None}

def calculate(result):
    rows=result['windows']
    total=sum(row['metrics']['elapsedSeconds'] for row in rows)
    counts={}
    for row in rows:
        for key,value in row['counts'].items():
            counts[key]=counts.get(key,0)+value
    snapshots=result.get('checks',[])
    return {
        'variant':result['variant'],'scenario':result['scenario'],'windows':len(rows),
        'elapsedWallSeconds':result.get('steadySeconds'),
        'sampledSeconds':total,'blocked':result.get('blocked'),
        'steadyMemory':{key:span(rows,key) for key in ('workingSetMiB','privateMiB')} if rows else {},
        'cpuOneCoreMedianPercent':median(row['metrics']['cpu']['oneCorePercent'] for row in rows) if rows else None,
        'visibleStyleWindowCount':sum(row['os']['visibleStyle'] for row in rows),
        'foregroundSampleFraction':sum(row['metrics']['activeFraction']*row['metrics']['elapsedSeconds'] for row in rows)/total if total else None,
        'hostActiveEndpoints':sum(row['hostActive'] for row in rows),
        'callbackCounts':counts,'unmatchedRenderEntries':counts.get('renderEntered',0)-counts.get('renderReturned',0),
        'fallbackCaptures':[row['minute'] for row in rows if row.get('capture',{}).get('verdict')=='render-fallback'],
        'errorWindows':[row['minute'] for row in rows if row['errors']],
        'statusMismatches':[row['minute'] for row in rows if not row['statusObserved']],
        'identityMismatches':[row['minute'] for row in rows if not row['terminalIdentitiesPreserved']],
        'workerCounts':sorted({row['workers'] for row in rows}),
        'actors':sorted({row['actors'] for row in rows}),
        'visibleActors':sorted({row['visibleActors'] for row in rows}),
        'lifecycleChecks':[(entry['check'],entry.get('expected'),entry.get('actual')) for entry in snapshots],
        'minimizedOreCompletions':len(result.get('visibility',{}).get('clockCompletionsInWindow',[])),
        'remountClock':result.get('afterRemount',{}).get('clock'),
    }

def series(result):
    for row in result['windows']:
        metrics=row['metrics']
        yield {
            'variant':result['variant'],'scenario':result['scenario'],'minute':row['minute'],
            'elapsedSeconds':row['elapsed'],'sampleSeconds':metrics['elapsedSeconds'],
            'desktopCpuOneCorePercent':metrics['cpu']['oneCorePercent'],
            'privateMiB':metrics['privateMiB']['median'],'workingSetMiB':metrics['workingSetMiB']['median'],
            'foregroundFraction':metrics['activeFraction'],'hostActiveEndpoint':row['hostActive'],
            'renderEntries':row['counts'].get('renderEntered',0),
            'renderReturns':row['counts'].get('renderReturned',0),
            'mineNotifications':row['counts'].get('notify:mine',0),
            'crewCallbacks':row['counts'].get('crewRefresh',0),
            'clockCallbacks':row['counts'].get('clockTimer',0),
            'quotaCallbacks':row['counts'].get('quotaTimer',0),'visibleActors':row['visibleActors'],
        }

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('input',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--csv',type=Path)
    args=parser.parse_args()
    records=[json.loads(path.read_text(encoding='utf-8'))
             for path in sorted(args.input.glob('*/result.json'))]
    runs=[calculate(record) for record in records]
    with args.output.open('x',encoding='utf-8',newline='\n') as f:
        json.dump(runs,f,indent=2)
        f.write('\n')
    if args.csv:
        rows=[row for record in records for row in series(record)]
        if rows:
            with args.csv.open('x',encoding='utf-8',newline='') as f:
                writer=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
                writer.writeheader()
                writer.writerows(rows)
