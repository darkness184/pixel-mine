"""Isolated native RC.5 benchmarking. Production files are never edited.

--profile adds timing wrappers ONLY to disposable copies for attribution.
--probe verifies current host/native fixture/clock capabilities before the matrix.
"""
from pathlib import Path
import argparse,ctypes,json,os,sys,time,subprocess,threading,zipfile,hashlib
R=Path(__file__).resolve().parents[3]
sys.path.insert(0,str(R/'tests/e2e/windows'))
from win32_driver import IsolatedHerdrSession,run_cli,get_status,user32,client_size
from metrics import sample_process,validate_isolation,summary,classify_capture,reserve_output
from PIL import Image

IDS=['thunder','golden','amber','lavender','sakura','nao-star','luna-moon','prism-hanfu']

def verify_package():
 archive=R/'dist/pixel-mine-v0.1.0-rc.5.zip'
 if hashlib.sha256(archive.read_bytes()).hexdigest().upper()!='83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871':raise RuntimeError('Unapproved RC.5 archive')
 with zipfile.ZipFile(archive) as z:
  for name in z.namelist():
   if (R/'scratch/phase24/rc5-extracted'/name).read_bytes()!=z.read(name):raise RuntimeError('Extracted runtime drift: '+name)
def install_profiler(home):
 # No timers, file/shared writes or transport per frame. Bounded in-memory data.
 pre="""\nconst __perfNow=()=>typeof performance?.now==='function'?performance.now():Date.now();
function __perfRecord(k,t){let all=globalThis.__pm24??={};let b=all[k]??={n:0,total:0,max:0,zeros:0,samples:[]};let dt=__perfNow()-t;b.n++;b.total+=dt;b.max=Math.max(b.max,dt);if(dt===0)b.zeros++;if(b.samples.length<4096)b.samples.push(dt);}
""".replace("typeof performance?.now", "typeof globalThis.performance?.now")
 def wrap(path,cls,methods):
  p=home/path;s=p.read_text(encoding='utf-8');tail=pre
  for method in methods:
   evidence=""
   if cls=='Mine' and method=='render':
    evidence="if(this.part==='mine'){try{const w=typeof window==='function'?window():window;const state={exportType:typeof window,attachedIsActiveType:typeof window.is_window_active,attachedActiveType:typeof window.active,nativeActive:w?.active,nativeVisible:w?.visible,mineReportedActive:this.windowIsActive()};globalThis.__pm24Window=state;const k=JSON.stringify(state),c=globalThis.__pm24WindowCounts??={};c[k]=(c[k]??0)+1;}catch{}}"
   tail+=f"\n{{const original={cls}.prototype.{method};if(original){cls}.prototype.{method}=function(...a){{const t=__perfNow();{evidence}try{{return original.apply(this,a);}}finally{{__perfRecord('{cls}.{method}'+(this.part?'.'+this.part:''),t);}}}};}}\n"
  p.write_text(s+tail,encoding='utf-8')
 wrap('mods/pixel-mine/main.js','Mine',['render','mineView','mineWorld','refreshCrew','scheduleAnimation'])
 wrap('mods/pixel-mine-spaces/main.js','Spaces',['render','grouped'])
 wrap('mods/pixel-mine/world-motion-2d.js','WorldMotion2D',['sync','tick'])
 # Instrument pure exported helpers in their own module scope, preserving args,
 # this, return values and exceptions. These are diagnostic disposable files.
 for path,names in [('mods/pixel-mine-spaces/agent-registry.js',['projectAgentRegistry']),('mods/pixel-mine/world-ui-layout.js',['layoutStageLabels']),('mods/pixel-mine/world-background.js',['computeBackgroundLayout','computeIslandPanoramaPlacement']),('mods/pixel-mine/scene.js',['worldStageScene','minerPortrait']),('mods/pixel-mine/world-work-art.js',['computeWorkingAuraLayout'])]:
  p=home/path;s=p.read_text(encoding='utf-8')+pre
  for name in names:
   # Function declarations are mutable local bindings in this ES module.
   s+=f"\n{{const original={name};{name}=function(...a){{const t=__perfNow();try{{return original.apply(this,a);}}finally{{__perfRecord('{name}',t);}}}};}}\n"
  p.write_text(s,encoding='utf-8')

SETUP="""import {View,div} from 'gpui-kit';
import {appHome,agents,spaces,panes,terminals,machines,shared,setShared,readTextFile,writeTextFile,closeOverlay,props} from 'herdr';
export default class Bench extends View{
 init(_,cx){cx.spawn(async()=>{let out;try{
 const a=JSON.parse(await readTextFile(appHome()+'/bench-input.json'));
 const h=globalThis.__pixelMineHost,sp=spaces().find(s=>s.active);if(!h)throw Error('No Pixel Mine host');
 const list=agents(),current=list.filter(w=>w.space===sp?.id);
 if(a.assign)list.forEach((w,i)=>setShared('pixel-mine.pick.'+w.space+'.'+w.address,a.ids[i%a.ids.length]));
 if(a.view){h.viewMode=a.view;setShared('pixel-mine.view.v1',a.view);}
 if(a.expand!=null)for(const s of spaces())setShared('pixel-mine.space-tree-preferences.v1.'+JSON.stringify([s.machine??null,s.id]),{version:1,expanded:a.expand,sort:'native'});
 if(a.effects!=null){setShared('pixel-mine.ambient.enabled',a.effects);setShared('pixel-mine.interactions.enabled',a.effects);setShared('pixel-mine.skill-vfx.enabled',a.effects);}
 if(a.reduced!=null)h.animation.reducedMotion=a.reduced;
 if(a.aura!=null){h.workingAuraEnabled=a.aura;setShared('pixel-mine.working-aura.enabled',a.aura);}
 if(a.zoom!=null)h.worldStage.setZoom(a.zoom,{allowFitRange:true});
 if(a.resetProfile){globalThis.__pm24={};globalThis.__pm24WindowCounts={};}
 const h2=h.worldStage,world=h.worldMotion2D;
 out={active:h.windowIsActive(),clock:typeof globalThis.performance?.now==='function'?'performance.now':'Date.now (1ms quantization)',nativeAgents:list.length,currentAgents:current.length,spaces:spaces().length,terminals:terminals().length,panes:panes().length,machines:machines().map(m=>({name:m.name,layout:m.layout})),view:h.viewMode,
 actors:world.actors.size,visibleActors:h.worldVisibleCount??null,camera:h2.camera,animationTime:h.animationTime,worldMotionTime:h.worldMotionTime,
 assetReady:{walk:h.walkAssets?.size,interact:h.interactAssets?.size,work:h.workAssets?.size,occlusion:h.occlusionAssets?.size,background:h.backgroundAssets?.size,expanded:h.expandedWorldAssets?.size},
 effects:h.effectPreferences(),profile:globalThis.__pm24??{},profiledWindowEvidence:globalThis.__pm24Window??null,profiledWindowEvidenceCounts:globalThis.__pm24WindowCounts??{},rows:current.map(w=>({address:w.address,space:w.space,tab:w.tab,pane:w.pane,status:w.status})),allRows:list.map(w=>({address:w.address,space:w.space,tab:w.tab,pane:w.pane,status:w.status})),
 retained:{actors:world.actors.size,reservations:world.reservations?.size,swimmers:h.worldSwim?.swimmers?.size,held:!!h.worldPickup?.held},
 };
 if(a.probeClock){const clock=typeof globalThis.performance?.now==='function'?()=>performance.now():()=>Date.now();let last=clock(),min=Infinity,positive=0,fractional=0,negative=0;for(let i=0;i<10000;i++){const t=clock(),d=t-last;if(d>0){min=Math.min(min,d);positive++;}if(t%1!==0)fractional++;if(d<0)negative++;last=t;}out.clockResolution={calls:10000,minPositiveMs:Number.isFinite(min)?min:null,positive,fractional,negative};}
 }catch(e){out={error:String(e),stack:e.stack};}
 await writeTextFile(appHome()+'/bench-output.json',JSON.stringify(out));closeOverlay(props().overlay);
 });}render(){return div();}}
"""

class NativeRun:
 def __init__(self,out,profile=False,topology='single',label='probe',status_events=False,package=None):
  reserve_output(out)
  self.out=out;self.profile=profile;self.topology=topology;self.status_events=status_events
  package=Path(package) if package is not None else R/'scratch/phase24/rc5-extracted'
  self.s=IsolatedHerdrSession('24a-'+topology+('-profile-' if profile else '-control-')+label,package,sidebar_px=450,install_readonly_observer=False,shared_seed={'pixel-mine.world-stage-zoom.v1':.5})
  self.s.prepare();validate_isolation(self.s.home,self.s.env['HC_SOCKET'])
  self.s.work=Path('C:/PixelMine-24A-'+str(os.getpid())+'-'+topology+('-profile-' if profile else '-control-')+label);self.s.work.mkdir(exist_ok=False)
  self.agent=self.s.work/'fixture.py'
  self.agent.write_text("import sys\nprint('\\x1b[2J\\x1b[HDisposable Phase 24A benchmark / no AI requests',flush=True)\ndef emit(s):print('\\x1b]7501;state='+s+':app=pixelbench\\x07',end='',flush=True)\nemit(sys.argv[1])\nfor line in sys.stdin:\n value=line.strip()\n if value in ['idle','working','blocked','error','done']:emit(value)\n",encoding='utf-8')
  if status_events:
   source=self.agent.read_text(encoding='utf-8').split('for line in sys.stdin:')[0]
   source+="import ctypes\nfrom pathlib import Path\nk=ctypes.windll.kernel32\nk.CreateEventW.restype=ctypes.c_void_p\nk.WaitForSingleObject.argtypes=[ctypes.c_void_p,ctypes.c_uint32]\nh=k.CreateEventW(None,False,False,sys.argv[2])\nassert h\nwhile k.WaitForSingleObject(h,0xffffffff)==0:\n value=Path(sys.argv[3]).read_text(encoding='utf-8').strip()\n if value in ['idle','working','blocked','error']:emit(value)\n"
   self.agent.write_text(source,encoding='utf-8')
  if profile:install_profiler(self.s.home)
  aux=self.s.home/'mods/benchmark-24a';aux.mkdir();(aux/'mod.json').write_text('{"place":"none"}');(aux/'main.js').write_text(SETUP,encoding='utf-8')
  self.rows=[];self.created=0;self.launch_runtime()
 def launch_runtime(self):
  start=time.perf_counter()
  try:
   self.s.launch();self.launch_seconds=time.perf_counter()-start
   self.foreground();self.cli('do','app.zoom_reset');self.cli('do','layout.resize','--id','sidebar','--px','450')
   self.cli('do','layout.resize','--id','spaces','--px','184')
  except Exception:self.close();raise
 def cli(self,*args):
  p=run_cli(list(map(str,args)),self.s.env,timeout=30)
  if p.returncode:raise RuntimeError(p.stdout+p.stderr)
  return json.loads(p.stdout) if p.stdout.strip().startswith(('{','[')) else p.stdout.strip()
 def foreground(self):
  from win32_driver import wt
  pid=wt.DWORD();user32.GetWindowThreadProcessId(self.s.hwnd,ctypes.byref(pid));assert pid.value==self.s.proc.pid
  user32.ShowWindow(self.s.hwnd,1);user32.SetForegroundWindow(self.s.hwnd);time.sleep(.15)
 def action(self,**args):
  p=self.s.home/'bench-output.json'
  if p.exists():p.unlink()
  (self.s.home/'bench-input.json').write_text(json.dumps(args))
  self.cli('do','mod.open','--name','benchmark-24a')
  for _ in range(150):
   if p.exists():
    d=json.loads(p.read_text(encoding='utf-8'));assert 'error' not in d,d;return d
   time.sleep(.04)
  raise RuntimeError('Benchmark auxiliary transport timeout')
 def grow(self,count):
  for i in range(self.created,count):
   group=i*min(count,4)//count if self.topology=='multi' else 0
   prior=(i-1)*min(count,4)//count if self.topology=='multi' and i else -1
   new=i==0 or self.topology=='multi' and group!=prior
   cmd='space.new' if new else 'tab.new'
   argv=[sys.executable,str(self.agent),['working','idle','blocked','error'][i%4]]
   if self.status_events:argv += ['Local\\pm24a-'+str(os.getpid())+'-'+str(i),str(self.s.work/f'state-{i}.txt')]
   self.cli('do',cmd,'--name','24A Grove '+str(group+1) if new else 'Worker '+str(i+1),'--folder',self.s.work,'--argv',json.dumps(argv))
  self.created=count
  deadline=time.monotonic()+45
  while True:
   d=self.action(assign=True,ids=IDS)
   if d['nativeAgents']==count and all(d['assetReady'].get(k)==8 for k in ['walk','interact','work']):break
   if time.monotonic()>deadline:raise RuntimeError('Agents/assets failed to settle: '+json.dumps(d))
   time.sleep(.5)
  return d
 def measure(self,label,count,view,seconds,repeats,warmup,**options):
  before=self.action(view=view,**options);self.foreground();time.sleep(warmup)
  root=self.s.proc.pid
  for repeat in range(repeats):
   self.foreground();snap=self.action(resetProfile=True)
   assert snap['nativeAgents']==count,snap
   start=time.time()
   metrics={'desktop':sample_process(root,seconds,.25,self.s.hwnd),'core':{'measured':False,'reason':'Native holder PID differs from HWND owner; core command line does not independently bind to the disposable profile. Desktop-only attribution retained.'}}
   end=self.action();status=get_status(self.s.env);assert not status['errors'],status['errors']
   # Automation may render on a desktop with no OS foreground window. Retain
   # the raw evidence and label it: host-active computation is measurable,
   # physical foreground/presented-FPS acceptance is a separate capability.
   metrics['desktop']['visibilityEvidence']='OS-foreground' if metrics['desktop']['activeFraction']==1 else ('OS-query-unavailable; host-reported-active' if not any(r['foregroundAvailable'] for r in metrics['desktop']['rawSamples']) else 'OS-background; host-reported-active')
   host_eligible=snap['active'] and end['active'] and end.get('animationTime',0)>snap.get('animationTime',0)
   prof=end.pop('profile',{});snap.pop('profile',None)
   for bucket in prof.values():bucket['distributionMs']=summary(bucket['samples'])
   row={'case':label,'agents':count,'topology':self.topology,'view':view,'trial':repeat+1,'instrumented':self.profile,'warmupSeconds':warmup,'requestedSampleSeconds':seconds,'wallStartUnix':start,'options':options,'dpiScale':self.s.dpi_scale,'globalZoom':status['zoom'],'physicalClient':client_size(self.s.hwnd),'sidebarLogicalPx':450,'before':snap,'after':end,'metrics':metrics,'jsInclusiveProfile':prof,'errors':status['errors']}
   capture=self.out/f'{label}-trial-{repeat+1}.png';self.cli('shot',capture)
   row['captureCheck']=classify_capture(Image.open(capture),self.s.dpi_scale,view)
   row['hostActiveEndpointEligible']=host_eligible
   self.rows.append(row)
   (self.out/'native-results.json').write_text(json.dumps(self.rows,indent=2)+'\n',encoding='utf-8')
   print(json.dumps({'case':label,'agents':count,'trial':repeat+1,'desktopCpuOneCore':round(metrics['desktop']['cpu']['oneCorePercent'],2),'desktopPrivateMiB':round(metrics['desktop']['privateMiB']['median'],1),'actors':end['actors'],'visibleActors':end['visibleActors'],'active':end['active']}),flush=True)
  self.cli('shot',self.out/(label+'.png'))
 def lifecycle(self,count):
  points=[]
  for i in range(8):
   self.action(view='cards' if i%2==0 else 'world');time.sleep(.7)
   points.append({'transition':i+1,'privateMiB':sample_process(self.s.proc.pid,.3)['privateMiB']['median'],'state':self.action()['retained']})
   (self.out/'lifecycle.json').write_text(json.dumps(points,indent=2)+'\n')
  self.action(view='world');self.foreground();time.sleep(3)
  self.cli('do','layout.switch','--name','pixel-mine');time.sleep(3)
  try:points.append({'transition':'layout-remount','privateMiB':sample_process(self.s.proc.pid,1)['privateMiB']['median'],'state':self.action()['retained']})
  except Exception as e:points.append({'transition':'layout-remount','verification':'incomplete','harnessError':str(e),'nativeStatus':get_status(self.s.env)})
  (self.out/'lifecycle.json').write_text(json.dumps(points,indent=2)+'\n')
 def burst(self,count):
  snap=self.action(view='cards',expand=True,resetProfile=True);events=[];failures=[]
  targets=snap['allRows'];assert len(targets)==count and len({a['address'] for a in targets})==count
  def send():
   try:
    for phase in range(3):
     for i,a in enumerate(targets):
      state=['working','idle','blocked','error'][(i+phase+1)%4]
      start=time.monotonic();(self.s.work/f'state-{i}.txt').write_text(state,encoding='utf-8')
      k=ctypes.windll.kernel32;k.OpenEventW.restype=ctypes.c_void_p;k.SetEvent.argtypes=[ctypes.c_void_p];k.CloseHandle.argtypes=[ctypes.c_void_p]
      handle=k.OpenEventW(2,False,'Local\\pm24a-'+str(os.getpid())+'-'+str(i))
      if not handle:raise RuntimeError('Missing disposable fixture event')
      try:assert k.SetEvent(handle),'Failed fixture event'
      finally:k.CloseHandle(handle)
      events.append({'phase':phase,'fixtureIndex':i,'requested':state,'seconds':time.monotonic()-start})
     time.sleep(1)
   except Exception as e:failures.append(str(e))
  t=threading.Thread(target=send);t.start();metrics=sample_process(self.s.proc.pid,12,.25,self.s.hwnd);t.join(timeout=35)
  if t.is_alive():raise RuntimeError('Bounded status burst did not finish')
  end=self.action();self.cli('shot',self.out/'status-burst.png')
  data={'agents':count,'mechanism':'Blocking Win32 events wake disposable OSC fixture processes; no CLI typing or production polling','events':events,'failures':failures,'metrics':metrics,'before':snap,'after':end,'nativeErrors':get_status(self.s.env)['errors'],'captureCheck':classify_capture(Image.open(self.out/'status-burst.png'),self.s.dpi_scale,'cards')}
  for b in end.get('profile',{}).values():b['distributionMs']=summary(b['samples'])
  (self.out/'status-burst.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf-8')
  print(json.dumps({'burstAgents':count,'sends':len(events),'failures':failures}),flush=True)
 def close(self):
  validate_isolation(self.s.home,self.s.env['HC_SOCKET']);self.s.close(keep_temp=True)

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--output',type=Path,required=True);ap.add_argument('--probe',action='store_true');ap.add_argument('--profile',action='store_true');ap.add_argument('--counts',default='1,8,16,32');ap.add_argument('--topology',choices=['single','multi'],default='single');ap.add_argument('--seconds',type=float,default=8);ap.add_argument('--repeats',type=int,default=3);ap.add_argument('--warmup',type=float,default=6);ap.add_argument('--diagnostics',action='store_true');ap.add_argument('--lifecycle-only',action='store_true');ap.add_argument('--burst-only',action='store_true');a=ap.parse_args()
 counts=[1] if a.probe else [int(n) for n in a.counts.split(',')]
 verify_package()
 for count in counts:
  n=NativeRun(a.output/f'n{count}',profile=a.profile,topology=a.topology,label='n'+str(count),status_events=a.burst_only)
  try:
   d=n.grow(count);n.foreground();time.sleep(1)
   if a.lifecycle_only:n.lifecycle(count);continue
   if a.burst_only:n.burst(count);continue
   if a.probe:
    n.action(view='world',resetProfile=True);time.sleep(2);d=n.action(probeClock=True);print(json.dumps(d,indent=2),flush=True)
    server=subprocess.run(['hc','server','status','--json'],env=n.s.env,capture_output=True,text=True)
    (n.out/'core-status.json').write_text(server.stdout+server.stderr,encoding='utf-8')
    result={'host':n.cli('--version'),'desktopPid':n.s.proc.pid,'dpiScale':n.s.dpi_scale,'physicalClient':client_size(n.s.hwnd),'nativeStatus':get_status(n.s.env),'snapshot':d,'launchSeconds':n.launch_seconds,'cpuSample':sample_process(n.s.proc.pid,3)}
    (n.out/'probe.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8');n.cli('shot',n.out/'probe.png');continue
   if a.topology=='single':
    for view in ['cards','world']:n.measure(view,count,view,a.seconds,a.repeats,a.warmup,expand=False,effects=True,aura=True,reduced=False,zoom=.5)
   else:
    for expanded in [False,True]:n.measure('tree-'+('expanded' if expanded else 'collapsed'),count,'cards',a.seconds,a.repeats,a.warmup,expand=expanded)
   if a.diagnostics and count==max(counts):
    for label,opts in [('effects-off',{'effects':False,'aura':False}),('aura-off',{'effects':True,'aura':False}),('reduced-motion',{'effects':True,'aura':True,'reduced':True}),('camera-25pct',{'effects':True,'aura':True,'reduced':False,'zoom':.25}),('camera-100pct',{'zoom':1})]:n.measure(label,count,'world',a.seconds,2,a.warmup,**opts)
    n.lifecycle(count)
  finally:n.close()

if __name__=='__main__':main()
