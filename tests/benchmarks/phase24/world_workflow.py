"""Disposable 24B.2 workflow observations, explicitly not performance cohorts.

Read-only render taps and OS-posted HWND messages are diagnostic instrumentation;
native zoom/Space commands and canonical movement APIs set disposable fixtures.
"""
import argparse,json,time,sys
from pathlib import Path
from PIL import Image
from optimized_world import OptimizedRun,verified_extract,R
from metrics import reserve_output,classify_capture
from win32_driver import post_move,post_click,user32,WM_LBUTTONDOWN,WM_LBUTTONUP,WM_MOUSEMOVE,MK_LBUTTON,pack_lparam,get_status,read_shared_safe
from test_23l4_zoom_layout import zoom as app_zoom

def prepare_spread(home):
 aux=home/'mods/spread-fixture';aux.mkdir();(aux/'mod.json').write_text('{"place":"none"}')
 (aux/'main.js').write_text('''import {View,div} from 'gpui-kit';import {setShared,closeOverlay,props} from 'herdr';
export default class Spread extends View{init(_,cx){cx.spawn(async()=>{const h=globalThis.__pixelMineHost,m=h.worldMotion2D,used=new Set();let moved=0;
for(const [key,actor] of m.actors){let placed=false;for(let y=300;y<=780&&!placed;y+=60){for(let x=280;x<=1300;x+=80){const sig=x+','+y;if(used.has(sig))continue;m.beginHeld(key,h.worldMotionTime);m.dropHeld(key,{x,y},h.worldMotionTime);const p=m.position(key);if(p.x===x&&p.y===y){used.add(sig);moved++;placed=true;break;}}}}
setShared('qa.b2.spread',{moved,actors:m.actors.size,mechanism:'beginHeld/dropHeld canonical validation; no direct position assignment; normal motion remains enabled'});closeOverlay(props().overlay);});}render(){return div();}}''',encoding='utf-8')

class WorkflowRun(OptimizedRun):
 def launch_runtime(self):
  self.s._inject_readonly_observer()
  prepare_spread(self.s.home)
  super().launch_runtime()

def main():
 p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);p.add_argument('--archive',type=Path,required=True);p.add_argument('--count',type=int,default=32);a=p.parse_args();reserve_output(a.output);package=verified_extract(a.archive,a.output/'extracted');n=WorkflowRun(a.output/'session',package,'b2flow',population='idle');records=[]
 try:
  n.action(view='cards');n.grow(a.count);n.action(view='world',labelMode='minimal',zoom=.5,effects=True,aura=True,reduced=False);n.foreground();time.sleep(12)
  for application,camera,mode in [(1,.5,'minimal'),(1.2,.25,'full'),(.8,1,'minimal')]:
   app_zoom(n.s,application);n.action(zoom=camera,labelMode=mode);time.sleep(3)
   name=f'world-app{application}-camera{camera}-{mode}.png';n.cli('shot',n.out/name);state=n.action();status=get_status(n.s.env)
   records.append({'test':'zoom-mode','applicationZoom':status['zoom'],'cameraZoom':state['camera']['zoom'],'labelMode':state['labelMode'],'globalAgents':state['nativeAgents'],'currentAgents':state['currentAgents'],'actors':state['actors'],'visibleActors':state['visibleActors'],'capture':name,'captureCheck':classify_capture(Image.open(n.out/name),n.s.dpi_scale,'world'),'errors':status['errors'],'mechanism':'Native zoom command and disposable preference harness; read-only telemetry'})
  app_zoom(n.s,1);n.action(zoom=.5,labelMode='minimal');time.sleep(1)
  # The motion controller alone validates/writes the diagnostic spread positions.
  n.cli('do','mod.open','--name','spread-fixture');time.sleep(1);n.cli('shot',n.out/'distributed.png')
  records.append({'test':'distributed-fixture','evidence':read_shared_safe(n.s.home).get('qa.b2.spread'),'observation':read_shared_safe(n.s.home).get('qa.e2e.obs'),'capture':'distributed.png','mechanism':'Disposable canonical motion API fixture, no freeze; layout remains dynamic'})
  post_move(n.s.hwnd,round(220*n.s.dpi_scale),round(410*n.s.dpi_scale));time.sleep(.4)
  data=read_shared_safe(n.s.home);obs=data.get('qa.e2e.obs',{});bounds=data.get('qa.e2e.bounds')
  actor=next((x for x in obs.get('actors',[]) if x.get('screenX',0)>30 and x.get('screenX',0)<400 and 60<x.get('screenY',0)<245 and not x.get('swimming') and not x.get('aboard')),None)
  if bounds and actor:
   # At 50% camera zoom the sprite is 31 logical pixels tall. Use its
   # center rather than the 24px offset inherited from larger zoom tests.
   sx=round((bounds['x']+actor['screenX'])*n.s.dpi_scale);sy=round((bounds['y']+actor['screenY']-15)*n.s.dpi_scale)
   post_click(n.s.hwnd,sx,sy);time.sleep(.4);status=get_status(n.s.env)
   records.append({'test':'sprite-terminal-focus','expectedPane':actor.get('pane'),'actualPane':status.get('focused_pane'),'pass':status.get('focused_pane')==actor.get('pane'),'mechanism':'Targeted HWND WM_MOUSE events, not physical device'})
   now=read_shared_safe(n.s.home).get('qa.e2e.obs',{});actor=next((x for x in now.get('actors',[]) if x['key']==actor['key']),actor)
   sx=round((bounds['x']+actor['screenX'])*n.s.dpi_scale);sy=round((bounds['y']+actor['screenY']-15)*n.s.dpi_scale)
   post_move(n.s.hwnd,sx,sy);time.sleep(.05)
   user32.PostMessageW(n.s.hwnd,WM_LBUTTONDOWN,MK_LBUTTON,pack_lparam(sx,sy));time.sleep(.2)
   pressed=read_shared_safe(n.s.home).get('qa.e2e.obs',{})
   for i in range(1,9):
    user32.PostMessageW(n.s.hwnd,WM_MOUSEMOVE,MK_LBUTTON,pack_lparam(sx+round(30*i/8),sy+round(5*i/8)))
    time.sleep(.045)
   time.sleep(.3)
   held=read_shared_safe(n.s.home).get('qa.e2e.obs',{});n.cli('shot',n.out/'held.png')
   records.append({'test':'click-drag-held','expectedKey':actor['key'],'heldKey':held.get('heldKey'),'phaseAfterPress':pressed.get('pickupPhase'),'phase':held.get('pickupPhase'),'pass':held.get('heldKey')==actor['key'],'mechanism':'OS-posted single press/drag, diagnostic read-only observer'})
   user32.PostMessageW(n.s.hwnd,WM_LBUTTONUP,0,pack_lparam(sx+30,sy+5));time.sleep(.5)
   released=read_shared_safe(n.s.home).get('qa.e2e.obs',{});n.cli('shot',n.out/'released.png')
   records.append({'test':'safe-release','phase':released.get('pickupPhase'),'pass':not released.get('heldKey'),'mechanism':'OS-posted release'})
  else:records.append({'test':'pointer','status':'BLOCKED','reason':'No safe visible actor or native stage bounds; no handler substitution'})
  prior=get_status(n.s.env)['space'];n.cli('do','space.new','--name','24B2 Other Grove','--folder',n.s.work,'--argv',json.dumps([sys.executable,str(n.agent),'idle']));time.sleep(3)
  small=n.action();n.cli('shot',n.out/'other-space.png')
  records.append({'test':'current-space-world','globalAgents':small['nativeAgents'],'currentAgents':small['currentAgents'],'actors':small['actors'],'pass':small['nativeAgents']==a.count+1 and small['currentAgents']==1 and small['actors']==1,'mechanism':'Native space.new with disposable process'})
  n.action(view='cards');time.sleep(1);n.cli('shot',n.out/'other-space-cards.png')
  n.cli('do','space.select','--id',prior);time.sleep(3);n.action(view='world');time.sleep(3);restored=n.action();n.cli('shot',n.out/'returned-space.png')
  records.append({'test':'return-space-world','globalAgents':restored['nativeAgents'],'currentAgents':restored['currentAgents'],'actors':restored['actors'],'pass':restored['nativeAgents']==a.count+1 and restored['currentAgents']==a.count and restored['actors']==a.count,'mechanism':'Native space.select, harness view selection; no physical acceptance claim'})
 except Exception as error:records.append({'test':'workflow-harness','status':'BLOCKED','reason':str(error).replace(str(n.s.home),'<isolated-profile>')})
 finally:
  (a.output/'workflow.json').write_text(json.dumps(records,indent=2)+'\n',encoding='utf-8',newline='\n');n.close()
 print(json.dumps([{k:r[k] for k in ('test','pass','status') if k in r} for r in records]))
if __name__=='__main__':main()
