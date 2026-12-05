"""Export new 24B.2 evidence without rewriting any prior measurement records."""
import argparse,csv,gzip,hashlib,json,shutil
from pathlib import Path
from PIL import Image,ImageDraw
from metrics import reserve_output,summary
from optimized_world import sampling_exclusions,configuration_exclusions
R=Path(__file__).resolve().parents[3];S=R/'scratch/phase24b2'

def main():
 p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);a=p.parse_args();D=a.output;reserve_output(D);raw={};rows=[];corrections=[]
 def sanitize(value):
  if isinstance(value,str):return value.replace(str(R),'<repo>').replace(R.as_posix(),'<repo>').replace(str(Path.home()),'<user-home>').replace(Path.home().as_posix(),'<user-home>')
  if isinstance(value,list):return [sanitize(v) for v in value]
  if isinstance(value,dict):return {k:sanitize(v) for k,v in value.items()}
  return value
 for dataset in sorted(S.glob('native-*')):
  if not dataset.is_dir():continue
  for file in sorted(dataset.glob('*/result.json')):
   x=sanitize(json.loads(file.read_text(encoding='utf-8')));key=file.relative_to(S).as_posix();raw[key]=x
   primary=dataset.name in ('native-approved-matrix','native-approved-init-repeat')
   control=dataset.name=='native-control-final'
   prototype=not(primary or control or dataset.name.startswith(('native-working','native-idle','native-approved','native-workflow')))
   exclusions=list(x.get('exclusions',[]));samples=x.get('metrics',[])
   if samples:exclusions+=sampling_exclusions(samples)
   captures=x.get('captures',[]);start=any(c['name']=='start' and c['verdict']=='render-fallback' for c in captures);later=any(c['name']!='start' and c['verdict']=='render-fallback' for c in captures)
   before=x.get('before',{});after=x.get('after',{})
   if before and after:exclusions+=configuration_exclusions(before,after,x.get('cameraZoom',.5),x.get('labelMode','minimal'),x.get('globalZoom',1))
   if any(c.get('copyDetails') for c in captures if c['name']!='final'):exclusions.append('startup-diagnostic-pointer-intervention')
   row={'dataset':dataset.name,'case':file.parent.name,'count':x['count'],'path':x['path'],'trial':x['trial'],'primary':primary,'control':control,'prototype':prototype,'diagnostic':bool(x.get('diagnostic')),'exclusions':sorted(set(exclusions)),'startupFallback':start,'laterFallback':later,'currentAgents':after.get('currentAgents'),'globalAgents':after.get('nativeAgents'),'actors':after.get('actors'),'visibleActors':after.get('visibleActors'),'renderedWorldAtEnd':bool(captures and captures[-1]['verdict']=='world-color-evidence; human-review-required'),'hostActiveBefore':before.get('active'),'hostActiveAfter':after.get('active'),'osForegroundFractions':[m['activeFraction'] for m in samples],'sampledSeconds':sum(m['elapsedSeconds'] for m in samples),'maxSamplingGapSeconds':max((b['t']-a['t'] for m in samples for a,b in zip(m['rawSamples'],m['rawSamples'][1:])),default=None)}
   row['fullyEligible']=not row['exclusions'];row['sourceSha256']=hashlib.sha256(file.read_bytes()).hexdigest().upper()
   rows.append(row)
  for file in (dataset/'package.json',dataset/'variant-manifest.json',dataset/'results.json',dataset/'workflow.json'):
   if file.is_file():
    data=sanitize(json.loads(file.read_text(encoding='utf-8')));raw[file.relative_to(S).as_posix()]=data
    if file.name=='package.json' and 'deep' in dataset.name and not data.get('diagnosticCopies'):
     corrections.append({'path':file.relative_to(S).as_posix(),'field':'diagnosticCopies','recorded':False,'actual':True,'basis':'Per-trial diagnostic=deep and retained injected attribution wrappers. Source archive is unchanged; only disposable copies were instrumented. Raw metadata retained, future writer fixed.'})
 # Include every measured prototype, with its exact source files pinned separately.
 algorithms={}
 for directory in sorted(S.glob('algorithm-*')):
  if not directory.is_dir():continue
  algorithms[directory.name]={f.name:hashlib.sha256(f.read_bytes()).hexdigest().upper() for f in directory.glob('*.mjs')}
  for file in directory.glob('timings*.json'):raw[file.relative_to(S).as_posix()]=json.loads(file.read_text(encoding='utf-8'))
 for file in [S/'counts-final/counts.json',S/'validation-final/validation.json']:
  raw[file.relative_to(S).as_posix()]=sanitize(json.loads(file.read_text(encoding='utf-8')))
 pure=[]
 for directory in sorted(S.glob('native-evaluation*')):
  file=directory/'results.json'
  if not file.exists():continue
  data=json.loads(file.read_text(encoding='utf-8'));raw[file.relative_to(S).as_posix()]=data
  for fixture in sorted({r['fixture'] for r in data}):
   by={v:summary([t for r in data if r['fixture']==fixture and r['variant']==v for t in r['timesMs']]) for v in sorted({r['variant'] for r in data})}
   pure.append({'dataset':directory.name,'fixture':fixture,'stats':by,'medianReduction':{v:1-b['median']/by['original']['median'] for v,b in by.items() if v!='original'}})
 encoded=(json.dumps(raw,ensure_ascii=False,separators=(',',':'))+'\n').encode()
 assert Path.home().name.lower().encode('utf-8') not in encoded.lower() and b'API_KEY' not in encoded
 (D/'raw-results.json.gz').write_bytes(gzip.compress(encoded,mtime=0))
 private=raw.get('native-private-scope/results.json',[])
 private_stats=[{'fixture':i,'stats':{v:summary([s['ms'] for r in private if r['fixture']==i and r['variant']==v for s in r['privateTryPlace']]) for v in ['original','c']},'placementAttempts':{v:sorted({s['calls'] for r in private if r['fixture']==i and r['variant']==v for s in r['privateTryPlace']}) for v in ['original','c']}} for i in sorted({r['fixture'] for r in private})]
 (D/'analysis.json').write_text(json.dumps({'definitions':{'primary':'Final candidate extracted-package cohorts, uninstrumented production modules; actual foreground and sampling validity qualified separately.','fullyEligible':'All captures/controller/count/host-active/sampling/foreground gates pass. Not presented FPS or a universal capacity limit.','startupFallback':'Never erased by recovery; prototype and diagnostics cannot establish final capacity.','visibility':'OS-foreground fractions are observed samples only; scheduling gaps >2s are excluded.','originalEvidence':'24A and24B.1 remain untouched; these are new results and supplemental eligibility analysis.','privateNativeTryPlace':'Separate clock-wrapped diagnostic copies, native Task, ten samples per fixture/variant. Clock/counter overhead not subtracted; do not substitute these for uninstrumented solver timings.'},'metadataCorrections':corrections,'trials':rows,'pureNativeSolver':pure,'privateNativeTryPlace':private_stats,'algorithmSources':algorithms},indent=2)+'\n',encoding='utf-8',newline='\n')
 with (D/'trials.csv').open('w',encoding='utf-8',newline='') as out:
  writer=csv.DictWriter(out,fieldnames=list(rows[0]),lineterminator='\n');writer.writeheader();writer.writerows(rows)
 captures=[('control-32.png',S/'native-control-final/transition-n32-t1/final.png','Official RC.5 control /32 actors'),('candidate-32-start.png',S/'native-approved-matrix/transition-n32-t1/start.png','Candidate /32 /startup interruption'),('candidate-32-steady.png',S/'native-approved-matrix/transition-n32-t1/final.png','Candidate /32 /after60-second sample'),('candidate-28.png',S/'native-approved-matrix/initialization-n28-t1/final.png','Candidate /28 /World initialization'),('candidate-32-full.png',S/'native-working-full/transition-n32-t1/final.png','Candidate /32 Working /Full labels'),('workflow-drag.png',S/'native-workflow-v2/session/held.png','Diagnostic observer /OS-posted drag attempt')]
 sheet=Image.new('RGB',(1800,1665),'#171326');draw=ImageDraw.Draw(sheet)
 for i,(name,source,title) in enumerate(captures):
  if not source.is_file():continue
  shutil.copyfile(source,D/name);im=Image.open(source).convert('RGB');im.thumbnail((890,510),Image.Resampling.LANCZOS);x=(i%2)*900;y=(i//2)*555;sheet.paste(im,(x,y+35));draw.text((x+8,y+10),title,fill='#EEE4FA')
 sheet.save(D/'contact-sheet.png',optimize=True)
 for dataset in ('native-approved-deep','native-control-final'):
  for origin in sorted((S/dataset).glob('*/copy-details.txt')):
   target=D/'diagnostics';target.mkdir(exist_ok=True);(target/(dataset+'-'+origin.parent.name+'.txt')).write_text(sanitize(origin.read_text(encoding='utf-8')).replace('\r\n','\n').rstrip('\n')+'\n',encoding='utf-8',newline='\n')
 entries=[{'path':f.relative_to(D).as_posix(),'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest().upper()} for f in sorted(D.rglob('*')) if f.is_file()]
 (D/'manifest.json').write_text(json.dumps({'baseline':'fdb7c02bc382c1eb6000d1c3971074780846bb11','runtimeReference':'da378aeceac07a8ff7537a89dfa9b532bfcdd19a','entries':entries},indent=2)+'\n',encoding='utf-8',newline='\n')
 print(json.dumps({'trials':len(rows),'primary':sum(r['primary'] for r in rows),'nativeReplayGroups':len(pure),'evidenceFiles':len(entries)}))
if __name__=='__main__':main()
