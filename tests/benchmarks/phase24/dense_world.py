"""24B.1: immutable controls and disposable-only construction diagnostics."""
import argparse,ctypes,json,subprocess,time
from pathlib import Path
from unittest.mock import patch
from PIL import Image
from native_baseline import NativeRun,SETUP,verify_package,R
from metrics import classify_capture,sample_process,summary,reserve_output
from win32_driver import get_status,client_size,post_click

def eligibility(snapshot,count,capture,errors):
 reasons=[]
 for field,reason,expected in [('nativeAgents','global-count',count),('currentAgents','current-space-count',count),('actors','actor-count',count),('visibleActors','visible-actor-count',count),('view','controller-mode','world'),('active','host-inactive',True)]:
  if snapshot.get(field)!=expected:reasons.append(reason)
 if errors:reasons.append('native-errors')
 if capture['verdict']=='render-fallback':reasons.append('native-fallback')
 elif capture['verdict']!='world-color-evidence; human-review-required':reasons.append('world-coverage')
 return reasons

def threshold_summary(rows):
 rows=[r for r in rows if not r.get('diagnostic',False) and not r.get('blocked',False)]
 result={}
 for path in sorted({r['path'] for r in rows}):
  groups={n:[r for r in rows if r['path']==path and r['count']==n] for n in sorted({r['count'] for r in rows if r['path']==path})}
  healthy=[n for n,rr in groups.items() if len(rr)>=3 and all(not r['exclusions'] for r in rr)]
  failed=[n for n,rr in groups.items() if len(rr)>=3 and all('native-fallback' in r['exclusions'] for r in rr)]
  result[path]={'highestRepeatablyHealthy':max(healthy,default=None),'lowestRepeatablyInterrupted':min(failed,default=None),'lowestReproducedInterruption':min((n for n,rr in groups.items() if len(rr)>=3 and sum('native-fallback' in r['exclusions'] for r in rr)>=2),default=None),'lowestObservedInterruption':min((n for n,rr in groups.items() if any('native-fallback' in r['exclusions'] for r in rr)),default=None),'mixedCounts':[n for n,rr in groups.items() if any('native-fallback' in r['exclusions'] for r in rr) and any(not r['exclusions'] for r in rr)],'counts':{n:{'trials':len(rr),'eligible':sum(not r['exclusions'] for r in rr),'fallback':sum('native-fallback' in r['exclusions'] for r in rr)} for n,rr in groups.items()}}
 return result

def copy_details(n,visual):
 if visual.get('verdict')!='render-fallback':return None
 u=ctypes.windll.user32;k=ctypes.windll.kernel32
 sequence=u.GetClipboardSequenceNumber()
 post_click(n.s.hwnd,round(610*n.s.dpi_scale/1.5),visual['amberLineY']+round(35*n.s.dpi_scale/1.5));time.sleep(.5)
 if u.GetClipboardSequenceNumber()==sequence:return {'verified':False,'reason':'OS-event did not change clipboard'}
 u.GetClipboardData.restype=ctypes.c_void_p;k.GlobalLock.argtypes=[ctypes.c_void_p];k.GlobalLock.restype=ctypes.c_void_p;k.GlobalUnlock.argtypes=[ctypes.c_void_p]
 if not u.OpenClipboard(None):return {'verified':False,'reason':'Clipboard not available'}
 try:
  handle=u.GetClipboardData(13)
  if not handle:return {'verified':False,'reason':'No Unicode diagnostic'}
  ptr=k.GlobalLock(handle)
  if not ptr:return {'verified':False,'reason':'Diagnostic lock failed'}
  try:text=ctypes.wstring_at(ptr)
  finally:k.GlobalUnlock(handle)
 finally:u.CloseClipboard()
 if not text.startswith('This view could not be re-rendered'):return {'verified':False,'reason':'Clipboard did not contain expected diagnostic; unrelated content discarded'}
 text=text.replace(str(n.s.home),'<isolated-profile>').replace(n.s.home.as_posix(),'<isolated-profile>')
 (n.out/'copy-details.txt').write_text(text,encoding='utf-8')
 n.cli('shot',n.out/'copy-details.png')
 return {'verified':True,'method':'Targeted Win32 posted pointer events, then prefix-validated native Copy details text','text':text}

TRACE="""
const __now=()=>performance.now();
function __enter(name,root=false,mode=null){
 const d=globalThis.__dense??={frames:[],calls:{},seq:0};
 if(root){const f={seq:++d.seq,start:__now(),mode,complete:false,recent:[],stack:[]};d.frames.push(f);if(d.frames.length>64)d.frames.shift();d.current=f;}
 const f=d.current;if(!f)return null;
 const t=__now();f.stack.push(name);f.recent.push({name,ms:t-f.start});if(f.recent.length>80)f.recent.shift();
 const b=d.calls[name]??={entered:0,returned:0,totalMs:0,maxMs:0,samples:[]};b.entered++;
 return {f,t,b,root};
}
function __leave(token,ok){if(!token)return;const {f,t,b,root}=token,dt=__now()-t;b.returned+=ok?1:0;b.totalMs+=dt;b.maxMs=Math.max(b.maxMs,dt);if(b.samples.length<2048)b.samples.push(dt);f.stack.pop();if(root){f.complete=ok;f.elapsedMs=__now()-f.start;}}
"""

def instrument(home,variant):
 def wrap(file,cls,methods):
  p=home/'mods/pixel-mine'/file;s=p.read_text(encoding='utf-8')+TRACE
  for name in methods:
   root=cls=='Mine' and name=='render'
   bypass="if(this.part!=='mine')return original.apply(this,args);" if root else ''
   extra="if(globalThis.__dense?.current){globalThis.__dense.current.projected=args[0]?.length;}" if name=='worldStageScene' else ''
   target=f'{cls}.prototype.{name}' if cls else name
   code=f"{{const original={target};if(typeof original==='function'){target}=function(...args){{{bypass}const token=__enter('{cls+'.' if cls else ''}{name}',{str(root).lower()},{'this.viewMode' if root else 'null'});{extra}let ok=false;try{{const out=original.apply(this,args);ok=true;return out;}}finally{{__leave(token,ok);}}}};}}\n"
   s+=code
  p.write_text(s,encoding='utf-8')
 wrap('main.js','Mine',['render','mineView','mineWorld','advanceAnimation','syncAnimations','refreshCrew','scheduleAnimation'])
 for file,cls,names in [('world-motion-2d.js','WorldMotion2D',['sync','tick','planWorkplaces','planEligible','advanceSubstep']),('world-stage.js','WorldStageController',['sync','projected']),('world-social.js','WorldSocialController',['sync','tick']),('world-activities.js','WorldActivityController',['sync','tick']),('world-swim.js','WorldSwimController',['sync','tick']),('world-ferry.js','WorldFerryController',['sync','tick'])]:wrap(file,cls,names)
 wrap('scene.js','',['worldStageScene','stageActorSprite','stageActorLabel','minerPortrait','stageActorVisibilityPass'])
 wrap('world-ui-layout.js','',['layoutStageLabels'])
 p=home/'mods/pixel-mine/world-ui-layout.js';s=p.read_text(encoding='utf-8')
 s+="""
 {const traced=layoutStageLabels;
 layoutStageLabels=function(projected,workers,options){
  const d=globalThis.__dense;
  if(d){d.labelInput={projected:projected.map(p=>({key:p.key,visible:p.visible,screenX:p.screenX,screenY:p.screenY,aboard:p.aboard,swimming:p.swimming})),workers:[...workers].map(([k,w])=>[k,{displayName:w.displayName,character:{id:w.character?.id,name:w.character?.name},status:{kind:w.status?.kind,label:w.status?.label},active:w.active,hovered:w.hovered}]),options:{...options,previousLabels:[...(options.previousLabels??new Map())]}};}
  globalThis.__b1LabelScope=[projected,workers,options];
  return globalThis.__b1UseCached&&globalThis.__b1CachedLabels?globalThis.__b1CachedLabels:traced(projected,workers,options);
 };
 globalThis.__b1BakeLabels=()=>{const [positions,workers,options]=globalThis.__b1LabelScope;
  const t=performance.now();globalThis.__b1CachedLabels=traced(positions,workers,{...options,previousLabels:new Map()});const coldMs=performance.now()-t;
  const t2=performance.now();const warm=traced(positions,workers,{...options,previousLabels:globalThis.__b1CachedLabels});const priorResultMs=performance.now()-t2;
  const spread=positions.map((p,i)=>({...p,screenX:18+(i%8)*50,screenY:24+Math.floor(i/8)*62}));const t3=performance.now();traced(spread,workers,{...options,previousLabels:new Map()});
  return {coldMs,priorResultMs,spreadGeometryMs:performance.now()-t3,labels:globalThis.__b1CachedLabels.size,warmLabels:warm.size,scope:'Native task; unchanged solver, same metadata; spread changes screen anchors only and is not applied to World actors'};};}
 """
 p.write_text(s,encoding='utf-8')
 wrap('card-view.js','',['premiumCardGrid','premiumCard'])
 scene=home/'mods/pixel-mine/scene.js';s=scene.read_text(encoding='utf-8')
 # One independent construction change in each diagnostic variant; never controls.
 substitutions={
  'no-actor-visuals':"{const original=stageActorSprite;stageActorSprite=(...a)=>div().size(0);}",
  'no-label-visuals':"{const original=stageActorLabel;stageActorLabel=(...a)=>div().size(0);}",
 }
 if variant in substitutions:s+='\n'+substitutions[variant]
 scene.write_text(s,encoding='utf-8')
 if variant=='no-aura':
  p=home/'mods/pixel-mine/world-work-art.js';p.write_text(p.read_text(encoding='utf-8')+'\ncomputeWorkingAuraLayout=(...args)=>null;\n',encoding='utf-8')

class DenseRun(NativeRun):
 def __init__(self,out,variant,label):
  self.variant=variant
  super().__init__(out,profile=False,label=label)
 def action(self,**args):
  result=super().action(**args)
  # mod.open is a toggle: wait for the previous auxiliary overlay's native
  # close to settle before another invocation can accidentally toggle it shut.
  for _ in range(40):
   if 'mod-benchmark-24a' not in get_status(self.s.env).get('overlays',[]):return result
   time.sleep(.05)
  raise RuntimeError('Auxiliary overlay close did not settle')
 def launch_runtime(self):
  if self.variant!='control':instrument(self.s.home,self.variant)
  aux=self.s.home/'mods/benchmark-24a/main.js'
  setup=SETUP.replace('effects:h.effectPreferences()','dense:globalThis.__dense??null,effects:h.effectPreferences()')
  setup=setup.replace('const h2=h.worldStage','if(a.bakeLabels){globalThis.__b1BakeResult=globalThis.__b1BakeLabels();globalThis.__b1UseCached=true;} if(a.unbakeLabels)globalThis.__b1UseCached=false;\n const h2=h.worldStage')
  setup=setup.replace('dense:globalThis.__dense??null','cardScroll:globalThis.__b1CardScroll?{offset:globalThis.__b1CardScroll.offset(),viewport:globalThis.__b1CardScroll.viewport_size(),content:globalThis.__b1CardScroll.content_size()}:null,bakedLabels:globalThis.__b1BakeResult??null,dense:globalThis.__dense??null')
  aux.write_text(setup,encoding='utf-8')
  original=subprocess.Popen
  with (self.out/'host-console.log').open('w',encoding='utf-8') as log:
   def logged(args,*a,**kwargs):
    if args==['herdr-app'] and kwargs.get('env',{}).get('HC_SOCKET')==self.s.env['HC_SOCKET']:kwargs.update(stdout=log,stderr=log)
    return original(args,*a,**kwargs)
   with patch('subprocess.Popen',logged):super().launch_runtime()

def run_case(output,count,path,trial,variant,warmup,seconds):
 short={'control':'c','trace':'t','no-actor-visuals':'a','no-label-visuals':'l','no-aura':'u','cached-label-layout':'k','primed-label-layout':'p'}[variant]
 n=DenseRun(output,variant,f'b1{short}{path[0]}{count}-{trial}')
 try:
  if path=='transition':n.action(view='cards')
  ready=n.grow(count)
  if path=='initialization':
   n.action(view='world');n.cli('do','layout.switch','--name','pixel-mine');time.sleep(2)
  else:n.action(view='world')
  n.cli('shot',n.out/'capture-start.png');start_visual=classify_capture(Image.open(n.out/'capture-start.png'),n.s.dpi_scale,'world')
  n.foreground();time.sleep(warmup)
  if variant in ['cached-label-layout','primed-label-layout']:
   n.action(bakeLabels=True);time.sleep(2)
   if variant=='primed-label-layout':n.action(unbakeLabels=True);time.sleep(2)
  before=n.action();n.cli('shot',n.out/'capture-warm.png');warm_visual=classify_capture(Image.open(n.out/'capture-warm.png'),n.s.dpi_scale,'world')
  n.foreground();metrics=sample_process(n.s.proc.pid,seconds,.25,n.s.hwnd)
  after=n.action();status=get_status(n.s.env);shot=n.out/'capture.png';n.cli('shot',shot)
  visual=classify_capture(Image.open(shot),n.s.dpi_scale,'world');exclusions=eligibility(after,count,visual,status['errors'])
  if not before['active']:exclusions.append('host-inactive-before')
  if any(v['verdict']=='render-fallback' for v in [start_visual,warm_visual]) and 'native-fallback' not in exclusions:exclusions.append('native-fallback')
  if after.get('animationTime',0)<=before.get('animationTime',0):exclusions.append('animation-clock-stopped')
  result={'variant':variant,'diagnostic':variant!='control','count':count,'globalAgents':after['nativeAgents'],'currentSpaceAgents':after['currentAgents'],'path':path,'trial':trial,'warmupSeconds':warmup,'sampleSeconds':seconds,'hostVersion':n.cli('--version'),'coreCliVersion':subprocess.check_output(['hc','--version'],text=True).strip(),'dpiScale':n.s.dpi_scale,'globalZoom':status['zoom'],'physicalClient':client_size(n.s.hwnd),'visual':visual,'exclusions':exclusions,'visibility':'OS-foreground' if metrics['activeFraction']==1 else 'OS-background/mixed; see host-active endpoints','metrics':metrics,'before':before,'after':after,'nativeErrors':status['errors']}
  result['copyDetails']=copy_details(n,visual)
  result['phaseCaptures']={'start':start_visual,'afterWarmup':warm_visual,'afterSample':visual}
  for v in (after.get('dense') or {}).get('calls',{}).values():v['distributionMs']=summary(v['samples'])
  (n.out/'result.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
  print(json.dumps({'variant':variant,'path':path,'count':count,'trial':trial,'exclusions':exclusions,'cpuOneCore':round(metrics['cpu']['oneCorePercent'],2),'traceLast':(after.get('dense') or {}).get('current',{}).get('stack')}),flush=True)
  return result
 except Exception as error:
  result={'variant':variant,'diagnostic':variant!='control','count':count,'path':path,'trial':trial,'blocked':True,'exclusions':['harness-transport-or-setup'],'harnessError':str(error).replace(str(n.s.home),'<isolated-profile>'),'readySnapshot':locals().get('ready')}
  try:
   n.cli('shot',n.out/'capture.png');visual=classify_capture(Image.open(n.out/'capture.png'),n.s.dpi_scale,'world');result['visual']=visual
   if visual['verdict']=='render-fallback':result['exclusions'].append('native-fallback')
   result['nativeErrors']=get_status(n.s.env)['errors'];result['copyDetails']=copy_details(n,visual)
  except Exception as capture_error:result['captureError']=str(capture_error).replace(str(n.s.home),'<isolated-profile>')
  (n.out/'result.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8');print(json.dumps(result),flush=True);return result
 finally:n.close()

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--output',type=Path,required=True);ap.add_argument('--counts',default='16,20,24,28,32');ap.add_argument('--paths',default='transition,initialization');ap.add_argument('--trials',type=int,default=1);ap.add_argument('--variant',default='control',choices=['control','trace','no-actor-visuals','no-label-visuals','no-aura','cached-label-layout','primed-label-layout']);ap.add_argument('--warmup',type=float,default=12);ap.add_argument('--seconds',type=float,default=12);a=ap.parse_args()
 verify_package();reserve_output(a.output);rows=[]
 for count in map(int,a.counts.split(',')):
  for path in a.paths.split(','):
   for trial in range(1,a.trials+1):
    row=run_case(a.output/f'{a.variant}-{path}-n{count}-t{trial}',count,path,trial,a.variant,a.warmup,a.seconds)
    rows.append(row);(a.output/'threshold-summary.json').write_text(json.dumps(threshold_summary(rows),indent=2)+'\n',encoding='utf-8')

if __name__=='__main__':main()
