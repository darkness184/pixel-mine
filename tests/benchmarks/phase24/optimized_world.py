"""24B.2 extracted-package acceptance; fresh disposable profile for every trial.

Uninstrumented cohorts are distinct from the optional two-function profiler.
No personal runtime, deadline, actor cap, effect or artwork changes.
"""
import argparse,json,subprocess,time,zipfile,hashlib
from pathlib import Path
from unittest.mock import patch
from PIL import Image
from native_baseline import NativeRun,SETUP,IDS,verify_package,R
from dense_world import eligibility,copy_details,instrument
from metrics import reserve_output,classify_capture,sample_process,summary
from win32_driver import get_status,client_size

def verified_extract(archive,destination):
 reserve_output(destination)
 with zipfile.ZipFile(archive) as z:
  for name in z.namelist():
   p=(destination/name).resolve()
   if not p.is_relative_to(destination.resolve()):raise ValueError('Unsafe ZIP path')
  z.extractall(destination)
  for name in z.namelist():assert (destination/name).read_bytes()==z.read(name),name
 return destination.resolve()

def acceptance_reasons(before,after,count,visuals,errors,zoom=.5):
 reasons=eligibility(after,count,visuals[-1],errors)
 if zoom!=.5:reasons=[r for r in reasons if r!='visible-actor-count']
 if any(v['verdict']=='render-fallback' for v in visuals) and 'native-fallback' not in reasons:reasons.append('native-fallback')
 if any(v['verdict'] not in ('render-fallback','world-color-evidence; human-review-required') for v in visuals):reasons.append('phase-world-coverage')
 if not before['active']:reasons.append('host-inactive-before')
 if after['animationTime']<=before['animationTime']:reasons.append('animation-clock-stopped')
 if any(b['entered']!=b['returned'] for b in after.get('times',{}).values()):reasons.append('incomplete-profile-call')
 return sorted(set(reasons))

def sampling_exclusions(samples,max_gap=2):
 reasons=[]
 for sample in samples:
  rows=sample.get('rawSamples',[])
  if not rows or any(b['t']-a['t']>max_gap for a,b in zip(rows,rows[1:])):reasons.append('sampling-discontinuity')
  if sample.get('activeFraction')!=1:reasons.append('not-continuously-observed-foreground')
 return sorted(set(reasons))

def configuration_exclusions(before,after,zoom,mode,global_zoom=1):
 reasons=[]
 if any(s.get('camera',{}).get('zoom')!=zoom for s in (before,after)):reasons.append('camera-configuration-drift')
 if any(s.get('labelMode')!=mode for s in (before,after)):reasons.append('label-mode-drift')
 if global_zoom!=1:reasons.append('application-zoom-drift')
 return reasons

def slim_profile(home):
 # Inclusive JS execution only; entries without returns expose interrupted calls.
 pre='''
function __b2Time(name,fn,self,args){const all=globalThis.__b2Times??={};const b=all[name]??={entered:0,returned:0,samples:[]};b.entered++;const t=performance.now();const out=fn.apply(self,args);b.returned++;if(b.samples.length<4096)b.samples.push(performance.now()-t);return out;}
'''
 for file,target,name in [('main.js','Mine.prototype.render','Mine.render'),('world-ui-layout.js','layoutStageLabels','layoutStageLabels')]:
  p=home/'mods/pixel-mine'/file
  guard="if(this.part!=='mine')return original.apply(this,args);" if file=='main.js' else ''
  p.write_text(p.read_text(encoding='utf-8')+pre+f"\n{{const original={target};{target}=function(...args){{{guard}return __b2Time('{name}',original,this,args);}};}}\n",encoding='utf-8',newline='\n')

class OptimizedRun(NativeRun):
 def __init__(self,out,package,label,profile=False,population='mixed'):
  self.slim=profile;self.population=population
  super().__init__(out,label=label,package=package)
 def action(self,**args):
  data=super().action(**args)
  for _ in range(40):
   if 'mod-benchmark-24a' not in get_status(self.s.env).get('overlays',[]):return data
   time.sleep(.05)
  raise RuntimeError('Auxiliary close barrier')
 def launch_runtime(self):
  if self.slim=='deep':
   instrument(self.s.home,'trace')
   p=self.s.home/'mods/pixel-mine/main.js';source=p.read_text(encoding='utf-8')
   anchor='if(root){const f='
   assert anchor in source
   source=source.replace(anchor,"if(root){if(d.current&&!d.current.complete){const failures=d.failures??=[];if(failures.length<32)failures.push(d.current);}const f=",1)
   p.write_text(source,encoding='utf-8',newline='\n')
  elif self.slim:slim_profile(self.s.home)
  if self.population!='mixed':
   self.agent.write_text(self.agent.read_text(encoding='utf-8').replace('emit(sys.argv[1])',f"emit('{self.population}')"),encoding='utf-8')
  setup=SETUP.replace('const h2=h.worldStage',"if(a.labelMode){h.worldLabelMode=a.labelMode;setShared('pixel-mine.world-labels.mode',a.labelMode);} if(a.resetTimes)globalThis.__b2Times={};\n const h2=h.worldStage")
  setup=setup.replace('effects:h.effectPreferences()',"times:globalThis.__b2Times??{},dense:globalThis.__dense??null,labelMode:h.worldLabelMode,worldLabels:[...(h.worldLabelLayout??[])],stage:{width:h.worldStage.width,height:h.worldStage.height},effects:h.effectPreferences()")
  if self.slim=='deep':
   aux=self.s.home/'mods/benchmark-24a'
   (aux/'reference.js').write_bytes((R/'tests/reference/world-ui-layout-rc5.mjs').read_bytes())
   setup="import {layoutStageLabels as referenceLabels} from './reference.js';\n"+setup
   check=""" if(a.verifyReference){const scope=globalThis.__b1LabelScope;const frame=globalThis.__dense?.current;if(scope&&frame?.complete&&frame.mode==='world'){const t=performance.now(),expected=referenceLabels(...scope);out.referenceComparison={equal:JSON.stringify([...expected])===JSON.stringify([...(h.worldLabelLayout??[])]),labels:expected.size,ms:performance.now()-t,mechanism:'Frozen RC.5 reference in native Task over last completed native World label inputs; no output substitution'};}else out.referenceComparison={inconclusive:true,reason:'No completed last World frame'};}
"""
   assert ' }catch(e){out=' in setup
   setup=setup.replace(' }catch(e){out=',check+' }catch(e){out=',1)
  (self.s.home/'mods/benchmark-24a/main.js').write_text(setup,encoding='utf-8')
  original=subprocess.Popen
  with (self.out/'host-console.log').open('w',encoding='utf-8') as log:
   def logged(args,*a,**kw):
    if args==['herdr-app'] and kw.get('env',{}).get('HC_SOCKET')==self.s.env['HC_SOCKET']:kw.update(stdout=log,stderr=log)
    return original(args,*a,**kw)
   with patch('subprocess.Popen',logged):super().launch_runtime()

def run_case(output,package,count,path,trial,*,profile=False,population='mixed',mode='minimal',zoom=.5,seconds=None,warmup=12):
 n=OptimizedRun(output,package,f'b2{path[0]}{count}t{trial}',profile,population)
 row={'count':count,'path':path,'trial':trial,'diagnostic':profile,'population':population,'labelMode':mode,'cameraZoom':zoom,'packageSource':str(package.relative_to(R)),'warmupSeconds':warmup,'sampleSeconds':seconds or (60 if count==32 else 15)}
 try:
  n.action(view='cards',labelMode=mode)
  ready=n.grow(count)
  n.action(view='world',zoom=zoom,effects=True,aura=True,reduced=False)
  if path=='initialization':n.cli('do','layout.switch','--name','pixel-mine');time.sleep(2)
  visuals=[]
  def capture(name):
   p=n.out/(name+'.png');n.cli('shot',p)
   v=classify_capture(Image.open(p),n.s.dpi_scale,'world')
   # Transient banners may recover before a posted click is handled. Never
   # risk clicking the recovered HUD during uninstrumented acceptance samples.
   details=copy_details(n,v) if profile=='deep' and v['verdict']=='render-fallback' else None
   if details and details.get('verified'):
    (n.out/('copy-details-'+name+'.txt')).write_text(details['text'],encoding='utf-8',newline='\n')
   visuals.append({'name':name,**v,'copyDetails':details});return v
  capture('start');n.foreground();time.sleep(warmup)
  before=n.action(resetTimes=True);capture('warm');n.foreground()
  samples=[];elapsed=0
  while elapsed<row['sampleSeconds']:
   duration=min(15,row['sampleSeconds']-elapsed)
   samples.append(sample_process(n.s.proc.pid,duration,.25,n.s.hwnd));elapsed+=duration
   capture('sample-'+str(elapsed))
  after=n.action(verifyReference=profile=='deep');status=get_status(n.s.env);visual=capture('final')
  reasons=acceptance_reasons(before,after,count,visuals,status['errors'],zoom)
  reasons+=sampling_exclusions(samples)
  reasons+=configuration_exclusions(before,after,zoom,mode,status['zoom'])
  for b in after['times'].values():b['distributionMs']=summary(b['samples'])
  row.update(before=before,after=after,exclusions=sorted(set(reasons)),nativeErrors=status['errors'],captures=visuals,metrics=samples,dpiScale=n.s.dpi_scale,globalZoom=status['zoom'],physicalClient=client_size(n.s.hwnd),hostVersion=n.cli('--version'),coreVersion=subprocess.check_output(['hc','--version'],text=True).strip(),copyDetails=copy_details(n,visual))
 except Exception as e:
  row.update(blocked=True,exclusions=['harness-setup-or-transport'],error=str(e).replace(str(n.s.home),'<isolated-profile>'))
  try:
   n.cli('shot',n.out/'failure.png');v=classify_capture(Image.open(n.out/'failure.png'),n.s.dpi_scale,'world');row.update(failureCapture=v,copyDetails=copy_details(n,v))
  except Exception as secondary:row['captureError']=str(secondary)
 finally:
  (n.out/'result.json').write_text(json.dumps(row,indent=2)+'\n',encoding='utf-8',newline='\n');n.close()
 print(json.dumps({k:row.get(k) for k in ['count','path','trial','population','diagnostic','exclusions']}),flush=True)
 return row

def main():
 p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);p.add_argument('--archive',type=Path,required=True);p.add_argument('--counts',default='16,20,24,28,32');p.add_argument('--paths',default='transition,initialization');p.add_argument('--trials',type=int,default=0);p.add_argument('--profile',action='store_true');p.add_argument('--deep-trace',action='store_true');p.add_argument('--population',default='mixed',choices=['mixed','idle','working']);p.add_argument('--mode',default='minimal',choices=['minimal','full','hidden']);p.add_argument('--zoom',type=float,default=.5);p.add_argument('--seconds',type=float);a=p.parse_args()
 verify_package();reserve_output(a.output);package=verified_extract(a.archive,a.output/'extracted');rows=[]
 (a.output/'package.json').write_text(json.dumps({'sha256':hashlib.sha256(a.archive.read_bytes()).hexdigest().upper(),'archive':str(a.archive),'productionInstrumentation':False,'diagnosticCopies':a.profile or a.deep_trace},indent=2)+'\n')
 for count in map(int,a.counts.split(',')):
  for path in a.paths.split(','):
   for trial in range(1,(a.trials or (3 if count>=24 else 1))+1):
    rows.append(run_case(a.output/f'{path}-n{count}-t{trial}',package,count,path,trial,profile='deep' if a.deep_trace else a.profile,population=a.population,mode=a.mode,zoom=a.zoom,seconds=a.seconds))
    (a.output/'results.json').write_text(json.dumps(rows,indent=2)+'\n',encoding='utf-8',newline='\n')
if __name__=='__main__':main()
