"""Export sanitized fixed 24A evidence. Run after all sampling has stopped."""
import csv,gzip,hashlib,json,shutil
from pathlib import Path
from PIL import Image,ImageDraw
from metrics import classify_capture,summary

R=Path(__file__).resolve().parents[3];S=R/'scratch/phase24';D=R/'docs/phase-24';E=D/'evidence'

def main():
 E.mkdir(parents=True,exist_ok=True);raw={};rows=[];profiles=[]
 for dataset in ['native-control-full','native-profile','native-multi','native-multi-repeat','native-burst-events','native-diagnostics']:
  for p in sorted((S/dataset).glob('n*/*.json')):
   if p.name not in ['native-results.json','status-burst.json','lifecycle.json']:continue
   data=json.loads(p.read_text(encoding='utf-8'));raw[p.relative_to(S).as_posix()]=data
   if p.name!='native-results.json':continue
   for x in data:
    shot=p.parent/(x['case']+'.png')
    guard=x.get('captureCheck') or classify_capture(Image.open(shot),x['dpiScale'],x['view'])
    eligible=x.get('hostActiveEndpointEligible',x['before']['active'] and x['after']['active'] and x['after']['animationTime']>x['before']['animationTime'])
    exclusion='render-fallback' if guard['verdict']=='render-fallback' else ('host-inactive-or-clock-stopped' if not eligible else '')
    if x['view']=='world' and guard['verdict']=='world-not-visually-confirmed':exclusion='World-not-visually-confirmed'
    x['review']={'captureCheck':guard,'exclusion':exclusion,'captureGranularity':'per-trial' if 'captureCheck' in x else 'case-end only; earlier trials not independently captured'}
    m=x['metrics']['desktop']
    rows.append({'dataset':dataset,'agentsGlobal':x['agents'],'currentAgents':x['after']['currentAgents'],'actors':x['after']['actors'],'case':x['case'],'trial':x['trial'],'profiled':x['instrumented'],'cpuOneCorePercent':m['cpu']['oneCorePercent'],'cpuMachinePercent':m['cpu']['machinePercent'],'privateMiB':m['privateMiB']['median'],'workingSetMiB':m['workingSetMiB']['median'],'seconds':m['elapsedSeconds'],'systemBusyPercent':m['systemBusyPercent'],'osForegroundFraction':m['activeFraction'],'hostActiveEndpoints':eligible,'exclusion':exclusion})
    for k,v in x.get('jsInclusiveProfile',{}).items():
     dist=v.get('distributionMs',summary(v['samples']))
     profiles.append({'dataset':dataset,'agents':x['agents'],'case':x['case'],'trial':x['trial'],'method':k,'calls':v['n'],'totalInclusiveMs':v['total'],'medianMs':dist['median'],'p95Ms':dist['p95'],'maxMs':v['max'],'retainedSamples':len(v['samples']),'exclusion':exclusion})
 raw['controllers.json']=json.loads((S/'controllers.json').read_text(encoding='utf-8'))
 raw['controllers.json']['samplingSemantics']='Each sample is elapsed batch time divided by batch size; percentiles are across normalized batch averages, individually timed calls only for batch=1. Annotation added during review; original timings unchanged.'
 raw['validation.json']=json.loads((S/'validation/validation.json').read_text(encoding='utf-8'))
 # Explicitly do not export probe core-status: contains a native machine alias.
 encoded=(json.dumps(raw,separators=(',',':'),ensure_ascii=False)+'\n').encode('utf-8')
 assert b'C:\\\\Users\\\\' not in encoded and b'C:/Users/' not in encoded
 (E/'raw-measurements.json.gz').write_bytes(gzip.compress(encoded,mtime=0))
 config={'schema':1,'date':'2026-12-05','sourceMain':'7491fe03a85f661696d1355b7e7429655bc9a4c5','runtime':'da378aeceac07a8ff7537a89dfa9b532bfcdd19a','host':{'desktop':'0.1.20','coreCli':'0.1.23','os':'Windows 11 build 26300','cpu':'AMD Ryzen 7 5700X3D','logicalProcessors':16,'physicalRamGiB':31.928016662597656,'node':'24.18.0','python':'3.14.4','dpiScale':1.5,'physicalClient':[1808,1039],'sidebarLogicalPx':450,'applicationZoom':1,'theme':'Sakura Dark / pixel-mine','powerAndOtherSystemLoad':'not controlled'},'protocol':{'primaryCounts':[1,8,16,32],'primaryWarmupSeconds':6,'primarySampleSeconds':8,'primaryRepeats':3,'order':'Fresh profile per count, Cards then World; multi-Space collapsed then expanded','nativeMotionRandomness':'unchanged, stochastic','nodeFixture':'deterministic index-based; constant motion rng 0.5','cpuScope':'desktop HWND owner only; core/GPU/fixture processes excluded','cpuUnits':'100% one logical core; machine percentage divides by 16','visibility':'OS-background; host-active endpoints and advancing animation clock; not presented FPS','profile':'Disposable modules only; inclusive overlapping samples bounded to 4096 per bucket','diagnostics':'Fixed-order contrasts; not causal A/B or full OS reduced-motion verification'},'evidence':{'nativeTrialRows':len(rows),'excludedRows':sum(bool(r['exclusion']) for r in rows),'statusBursts':'two separate 12-second profile windows, in compressed raw bundle','physicalInteractionAcceptance':False}}
 (E/'config.json').write_text(json.dumps(config,indent=2)+'\n',encoding='utf-8',newline='\n')
 for name,data in [('native-trials.csv',rows),('native-inclusive-timings.csv',profiles)]:
  with (E/name).open('w',encoding='utf-8',newline='') as f:
   w=csv.DictWriter(f,fieldnames=list(data[0]),lineterminator='\n');w.writeheader();w.writerows(data)
 shots=[('world-1.png','native-control-full/n1/world.png','1 current-Space agent / World'),('world-16.png','native-control-full/n16/world.png','16 current-Space agents / World'),('world-32-interrupted.png','native-control-full/n32/world.png','32 agents / render interrupted (excluded)'),('tree-32.png','native-multi-repeat/n32/tree-expanded.png','32 global / 8 current / expanded tree')]
 sheet=Image.new('RGB',(1400,900),'#171326');draw=ImageDraw.Draw(sheet)
 for i,(dest,source,label) in enumerate(shots):
  shutil.copyfile(S/source,E/dest)
  im=Image.open(E/dest).convert('RGB');im.thumbnail((690,405),Image.Resampling.LANCZOS)
  x=(i%2)*700;y=(i//2)*450;sheet.paste(im,(x,y+30));draw.text((x+10,y+8),label,fill='#eee4fa')
 sheet.save(E/'native-contact-sheet.png',optimize=True)
 files=[{'path':p.relative_to(D).as_posix(),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest().upper()} for p in sorted(E.iterdir()) if p.name!='manifest.json']
 (E/'manifest.json').write_text(json.dumps({'sourceMain':'7491fe03a85f661696d1355b7e7429655bc9a4c5','runtime':'da378aeceac07a8ff7537a89dfa9b532bfcdd19a','evidenceClass':'Native CLI captures / harness setup and diagnostic disposable instrumentation; no physical acceptance or presented FPS','files':files},indent=2)+'\n',encoding='utf-8',newline='\n')
 print(json.dumps({'trials':len(rows),'profileBuckets':len(profiles),'excluded':sum(bool(r['exclusion']) for r in rows),'evidenceBytes':sum(f['bytes'] for f in files)},indent=2))

if __name__=='__main__':main()
