"""Sanitized 24B.1 evidence only; approved 24A files are never rewritten."""
import csv,gzip,hashlib,json,shutil
from pathlib import Path
from PIL import Image,ImageDraw
from dense_world import eligibility,threshold_summary
from metrics import reserve_output

R=Path(__file__).resolve().parents[3];S=R/'scratch/phase24b1';D=R/'docs/phase-24/evidence-24b1'

def main():
 reserve_output(D);raw={};rows=[];controls=[]
 datasets=['control-scout-v3','control-edge','control-confirm','control-floor','control-top','trace-first']+[p.name for p in sorted(S.glob('diagnostic-*')) if p.is_dir()]
 for dataset in datasets:
  for p in sorted((S/dataset).glob('*/result.json')):
   x=json.loads(p.read_text(encoding='utf-8'));name=p.relative_to(S).as_posix();raw[name]=x
   exclusions=list(x['exclusions'])
   if x.get('after'):
    exclusions=list(dict.fromkeys(exclusions+eligibility(x['after'],x['count'],x['visual'],x['nativeErrors'])))
   row={'dataset':dataset,'case':p.parent.name,'variant':x['variant'],'path':x['path'],'count':x['count'],'diagnostic':x['diagnostic'],'blocked':x.get('blocked',False),'exclusions':exclusions}
   if x.get('metrics'):
    row.update(cpuOneCorePercent=x['metrics']['cpu']['oneCorePercent'],osForegroundFraction=x['metrics']['activeFraction'],hostActiveBefore=x['before']['active'],hostActiveAfter=x['after']['active'],globalAgents=x['globalAgents'],currentSpaceAgents=x['currentSpaceAgents'],actors=x['after']['actors'],visibleActors=x['after']['visibleActors'],renderedWorldAtEnd=x['visual']['verdict']=='world-color-evidence; human-review-required',phaseCaptures=x.get('phaseCaptures','endpoint only'))
   if x.get('copyDetails',{}):row['copyDetailsVerified']=x['copyDetails'].get('verified',False)
   rows.append(row)
   if not x['diagnostic'] and not x.get('blocked'):controls.append(row)
   if (x.get('copyDetails') or {}).get('verified'):
    q=D/'diagnostics';q.mkdir(exist_ok=True)
    (q/(dataset+'-'+p.parent.name+'.txt')).write_text(x['copyDetails']['text'].replace('\r\n','\n'),encoding='utf-8',newline='\n')
 for rel in ['card-scroll-v2/results.json','list-probe-final/results.json','label-replay/results.json','label-replay/captured-input.json','validation-final/validation.json','validation-final/dense-validation.json']:
  raw[rel]=json.loads((S/rel).read_text(encoding='utf-8'))
 encoded=(json.dumps(raw,ensure_ascii=False,separators=(',',':'))+'\n').encode()
 assert Path.home().name.lower().encode('utf-8') not in encoded.lower() and b'C:/Users/' not in encoded and b'API_KEY' not in encoded
 (D/'raw-results.json.gz').write_bytes(gzip.compress(encoded,mtime=0))
 (D/'thresholds.json').write_text(json.dumps({'definition':'Control-only, full snapshot rows. At least 3 trials, all eligible for healthy; lowestReproduced requires at least 2 fallbacks in at least 3 trials. Blocked attempts retained separately. These are bounded capture results, not a universal cap.','summary':threshold_summary(controls),'controlRows':controls,'allRows':rows},indent=2)+'\n',encoding='utf-8',newline='\n')
 fields=['dataset','case','variant','path','count','diagnostic','blocked','globalAgents','currentSpaceAgents','actors','visibleActors','cpuOneCorePercent','osForegroundFraction','hostActiveBefore','hostActiveAfter','renderedWorldAtEnd','exclusions']
 with (D/'trials.csv').open('w',encoding='utf-8',newline='') as f:
  w=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore',lineterminator='\n');w.writeheader();w.writerows(rows)
 captures=[('control-16.png','control-floor/control-initialization-n16-t1/capture.png','Control: 16 actors / World initialization'),('control-32-interrupted.png','control-top/control-transition-n32-t1/capture.png','Control: 32 actors / interrupted'),('diagnostic-32-cached.png','diagnostic-cached-label-layout/cached-label-layout-transition-n32-t1/capture.png','DIAGNOSTIC ONLY: 32 actors / cached labels'),('cards-scrolled.png','card-scroll-v2/cards-scrolled.png','Cards: native wheel / full offscreen construction'),('retained-rows.png','list-probe-final/retained.png','Native API probe: retained rows in lazy list')]
 sheet=Image.new('RGB',(1400,900),'#171326');draw=ImageDraw.Draw(sheet)
 for i,(dest,src,label) in enumerate(captures):
  shutil.copyfile(S/src,D/dest)
  if i<4:
   im=Image.open(D/dest).convert('RGB');im.thumbnail((690,405),Image.Resampling.LANCZOS);x=i%2*700;y=i//2*450;sheet.paste(im,(x,y+30));draw.text((x+10,y+8),label,fill='#EEE4FA')
 sheet.save(D/'contact-sheet.png',optimize=True)
 entries=[{'path':p.relative_to(D).as_posix(),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest().upper()} for p in sorted(D.rglob('*')) if p.is_file()]
 (D/'manifest.json').write_text(json.dumps({'baseline':'99c4a0b52c71a1d81f097929bf276702c11edd27','runtime':'da378aeceac07a8ff7537a89dfa9b532bfcdd19a','upstreamSourceTag':'v0.1.20','upstreamSourceCommit':'4db83ff8e282aa4fb2fbfb35b7b3b9b302dd525e','entries':entries},indent=2)+'\n',encoding='utf-8',newline='\n')
 print(json.dumps({'rows':len(rows),'qualifiedControlAttempts':len(controls),'thresholds':threshold_summary(controls)},indent=2))

if __name__=='__main__':main()
