"""23L.4 isolated native zoom matrix. Native zoom/layout commands; synthetic crew and
read-only telemetry in a disposable copy. No AI processes or personal runtime writes.
Pointer tests are targeted Win32 messages, never physical-device acceptance.
"""
from __future__ import annotations
import argparse,json,time,sys
from pathlib import Path
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parent))
from win32_driver import *
from background_seams import analyze_capture
R=Path(__file__).resolve().parents[3]

def instrument(s):
 p=s.home/'mods/pixel-mine/main.js'; t=p.read_text(encoding='utf-8')
 t=t.replace('  return crewFor(agentList, space?.id, paneList, space?.tabs);', "  return crewFor(paneList.filter(p => space?.tabs?.some(t=>t.id===p.tab)).map(p=>({space:space.id,pane:p.pane,address:p.terminal,app:'codex',status:'idle',title:'Disposable Zoom QA'})).slice(0,globalThis.__zoomCrewCount ?? 3), space?.id, paneList, space?.tabs);")
 t=t.replace('    const part = this.part;', "    if (this.part === 'mine') { globalThis.__zoomHost = this; }\n    const part = this.part;")
 t=t.replace('      const stageWidth = stageDims.width;', "      setShared('qa.zoom.world', {zoom:settings().zoom,raw:this._measuredStageBox,dims:stageDims});\n      const stageWidth = stageDims.width;")
 t=t.replace('    const quotaFor = worker =>', "    setShared('qa.zoom.cards', {zoom:settings().zoom,rawWidth:this.cardContentWidth,grid});\n    const quotaFor = worker =>")
 # Keep tap before normalization to measure actual native callback units.
 t=t.replace('          onStageMouseMove: (event, cx2) => {', "          onStageMouseMove: (event, cx2) => {\n            setShared('qa.zoom.bounds', event.bounds);")
 p.write_text(t,encoding='utf-8')
 scene=s.home/'mods/pixel-mine/scene.js';t=scene.read_text(encoding='utf-8');t="import {setShared} from 'herdr';\n"+t;t=t.replace('  const bgLayout = computeBackgroundLayout(cam, { verifiedAssets: backgroundAssets });', "  const bgLayout = computeBackgroundLayout(cam, { verifiedAssets: backgroundAssets });\n  {const geometry={background:bgLayout,panorama:computeIslandPanoramaPlacement(cam,{verifiedAssets:backgroundAssets}),hud:bounds};const sig=JSON.stringify(geometry);if(globalThis.__zoomGeometry!==sig){globalThis.__zoomGeometry=sig;setShared('qa.zoom.layers',geometry);}}");scene.write_text(t,encoding='utf-8')
 d=s.home/'mods/zoom-qa';d.mkdir()
 (d/'mod.json').write_text('{"place":"none","title":"Zoom QA"}')
 (d/'main.js').write_text("""import {View,div} from 'gpui-kit';
import {appHome,readTextFile,writeTextFile,closeOverlay,props,setShared} from 'herdr';
export default class QA extends View {
 init(_,cx){cx.spawn(async()=>{let out;try{
 const a=JSON.parse(await readTextFile(appHome()+'/qa-zoom-input.json'));
 const h=globalThis.__zoomHost;if(!h)throw Error('Missing host');
 if(a.view)h.viewMode=a.view;
 if(a.crewCount!=null)globalThis.__zoomCrewCount=a.crewCount;
 if(a.locate!=null)h.worldStage.locateActor([...h.worldMotion2D.actors.keys()][a.locate]);
 if(a.camera==='fit')h.worldStage.fitIsland();
 else if(a.camera!=null)h.worldStage.setZoom(a.camera,{allowFitRange:true});
 setShared('qa.zoom.bump',Date.now());out={ok:true};
 }catch(e){out={error:String(e)}}
 await writeTextFile(appHome()+'/qa-zoom-output.json',JSON.stringify(out));closeOverlay(props().overlay);
 });}render(){return div();}}
""",encoding='utf-8')

def control(s,**kwargs):
 (s.home/'qa-zoom-input.json').write_text(json.dumps(kwargs))
 out=s.home/'qa-zoom-output.json'
 if out.exists():out.unlink()
 run_cli(['do','mod.open','--name','zoom-qa'],s.env)
 for _ in range(50):
  if out.exists():
   data=json.loads(out.read_text());assert data.get('ok'),data;break
  time.sleep(.04)
 else:raise RuntimeError('QA control timeout')
 time.sleep(.25)

def zoom(s,z):
 for _ in range(35):
  current=float(get_status(s.env)['zoom'])
  if abs(current-z)<.01:return
  r=run_cli(['do','app.zoom_in' if current<z else 'app.zoom_out'],s.env)
  assert r.returncode==0,r.stderr
  time.sleep(.04)
 raise RuntimeError('Requested native zoom unavailable '+str(z))

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--package-dir',type=Path,required=True);ap.add_argument('--output-dir',type=Path,required=True);ap.add_argument('--quick',action='store_true');ap.add_argument('--background-only',action='store_true');ap.add_argument('--allow-seams',action='store_true');ap.add_argument('--interactions-only',action='store_true');ap.add_argument('--widths',default='350,450,680');ap.add_argument('--levels',default='.5,.7,.8,.9,1,1.1,1.2,1.5,2.2');a=ap.parse_args()
 out=a.output_dir;out.mkdir(parents=True,exist_ok=True);shots=out/'shots';shots.mkdir(exist_ok=True)
 s=IsolatedHerdrSession('23l4-matrix',a.package_dir,sidebar_px=395);s.prepare();instrument(s);s.launch();rows=[]
 try:
  for i in range(3):
   cmd='space.new' if i==0 else 'tab.new'
   run_cli(['do',cmd,'--name','zoom-qa-'+str(i),'--folder',str(s.work),'--argv','["cmd.exe"]'],s.env)
  time.sleep(1)
  widths=[395] if a.quick else [int(v) for v in a.widths.split(',')]
  levels=[1,.7,1.2,1] if a.quick else [float(v) for v in a.levels.split(',')]
  def capture(view,width,z,camera=None,label=''):
   time.sleep(.18)
   sh=read_shared_safe(s.home);st=get_status(s.env)
   measurement=sh.get('qa.zoom.'+view,{})
   if view=='world':
    # Find canvas via fresh OS-generated moves; no state/controller handlers invoked.
    for y in range(round(110*z),min(client_size(s.hwnd)[1]-30,round(360*z)),max(5,round(22*z))):
     post_move(s.hwnd,round(25*z*s.dpi_scale),round(y*s.dpi_scale));time.sleep(.025)
    time.sleep(.1);sh=read_shared_safe(s.home);measurement=sh.get('qa.zoom.world',{})
   name=f'{view}-w{width}-app{z:g}-cam{camera}{label}-{len(rows):03d}.png';path=shots/name
   run_cli(['shot',str(path)],s.env)
   row={'view':view,'sidebarLayoutWidth':width,'globalZoom':st['zoom'],'requestedCamera':camera,'dpiScale':s.dpi_scale,'physicalWindow':client_size(s.hwnd),'windowViewport':{'width':client_size(s.hwnd)[0]/s.dpi_scale,'height':client_size(s.hwnd)[1]/s.dpi_scale},'measurement':measurement,'camera':sh.get('qa.e2e.obs',{}).get('cam') if view=='world' else None,'projectedActors':sh.get('qa.e2e.obs',{}).get('actors',[]) if view=='world' else [],'windowCanvasBounds':sh.get('qa.zoom.bounds') if view=='world' else None,'layers':sh.get('qa.zoom.layers') if view=='world' else None,'errors':st['errors'],'screenshot':str(path.relative_to(out)),'evidence':'native renderer; synthetic crew; harness view/camera setup; native app zoom/layout commands'}
   if view=='world' and measurement.get('raw'):
    dims=measurement['dims'];raw=measurement['raw'];row['projectionMatchesCallback']=abs(dims['width']-raw['width']/st['zoom'])<=1.1 and abs(dims['height']-raw['height']/st['zoom'])<=1.1
   if view=='world' and row['windowCanvasBounds']:
    b=row['windowCanvasBounds'];dpi=s.dpi_scale;im=Image.open(path).convert('RGB')
    x=min(im.width-1,round((b['x']+b['width']-4)*dpi));y0=round((b['y']+3)*dpi);y1=min(im.height,round((b['y']+b['height']-3)*dpi));run=longest=0
    for y in range(y0,y1):
     if im.getpixel((x,y))==(23,19,38):run+=1;longest=max(longest,run)
     else:run=0
    row['renderedRightEdge']={'longestChromeRunPx':longest,'noLargeBlankRectangle':longest<12}
    row['physicalCanvasDimensions']={'width':b['width']*dpi,'height':b['height']*dpi}
   if view=='world' and row['windowCanvasBounds']:
    row['internalBackgroundSeams']=analyze_capture(path,row)
   rows.append(row);print(json.dumps({k:row[k] for k in ['view','sidebarLayoutWidth','globalZoom','requestedCamera','measurement','errors']}),flush=True)
  for width in ([] if a.interactions_only else widths):
   run_cli(['do','layout.resize','--id','sidebar','--px',str(width)],s.env)
   for z in levels:
    zoom(s,z)
    if not a.background_only:
     control(s,view='cards');capture('cards',width,z)
    control(s,view='world')
    for camera in (['fit',.25] if a.quick else ['fit',.25,.5,1]):
     control(s,camera=camera);capture('world',width,z,camera)
  if a.background_only:
   (out/'measurements.json').write_text(json.dumps(rows,indent=2))
   assert all(not r['errors'] for r in rows)
   assert all(r.get('renderedRightEdge',{}).get('noLargeBlankRectangle',True) for r in rows)
   assert all(r.get('projectionMatchesCallback',True) for r in rows)
   assert all(r['requestedCamera']=='fit' or abs(r['camera']['zoom']-r['requestedCamera'])<.001 for r in rows)
   if not a.allow_seams:assert all(not r['internalBackgroundSeams']['seams'] for r in rows), 'Internal background seam detected'
   return 0
  interactions=[]
  control(s,crewCount=1);time.sleep(.4)
  # Native zoom sequence without view remount; preserve camera 50% throughout.
  run_cli(['do','layout.resize','--id','sidebar','--px','395'],s.env)
  control(s,view='world',camera=.5)
  for z in [1,.7,1.2,1]:
   zoom(s,z);capture('world',395,z,.5,'-sequence')
   actual=read_shared_safe(s.home)['qa.e2e.obs']['cam']['zoom']
   interactions.append({'test':'zoom-sequence-camera-preserved','globalZoom':z,'cameraZoom':actual,'pass':abs(actual-.5)<.001})
  run_cli(['do','app.zoom_reset'],s.env);time.sleep(.2)
  interactions.append({'test':'native-zoom-reset-keeps-camera','pass':abs(read_shared_safe(s.home)['qa.e2e.obs']['cam']['zoom']-.5)<.001})
  # Targeted HWND mouse messages test production hit-testing and pickup handlers.
  for z in [.7,1.2]:
   zoom(s,z);control(s,view='world',camera=.65,locate=0);capture('world',395,z,.65,'-pointer')
   sh=read_shared_safe(s.home);b=sh['qa.zoom.bounds'];obs=sh['qa.e2e.obs'];actor=obs['actors'][0]
   def pt(x,y):return round((b['x']+x*z)*s.dpi_scale),round((b['y']+y*z)*s.dpi_scale)
   x,y=pt(actor['screenX'],actor['screenY']-24)
   post_move(s.hwnd,x,y);time.sleep(.2)
   post_click_drag_pickup(s.hwnd,x,y,x+round(20*z*s.dpi_scale),y+round(4*z*s.dpi_scale),release=False)
   time.sleep(.25);held=read_shared_safe(s.home).get('qa.e2e.obs',{})
   run_cli(['shot',str(shots/f'pointer-held-app{z}.png')],s.env)
   interactions.append({'test':'OS-message-pickup','globalZoom':z,'expectedKey':actor['key'],'heldKey':held.get('heldKey'),'pass':held.get('heldKey')==actor['key']})
   user32.PostMessageW(s.hwnd,WM_LBUTTONUP,0,pack_lparam(x+round(20*z*s.dpi_scale),y+round(4*z*s.dpi_scale)));time.sleep(.4)
   released=read_shared_safe(s.home).get('qa.e2e.obs',{})
   interactions.append({'test':'OS-message-safe-release','globalZoom':z,'phase':released.get('pickupPhase'),'pass':not released.get('heldKey')})
   before=get_status(s.env)['zoom'];post_wheel(s.hwnd,*pt(30,70),notches=1);time.sleep(.25)
   interactions.append({'test':'unmodified-wheel-keeps-global-zoom','globalZoom':z,'pass':get_status(s.env)['zoom']==before})
  # Native Space switch then return, with Cards/World setup through harness.
  before=get_status(s.env)['space'];run_cli(['do','space.new','--name','zoom-second','--folder',str(s.work),'--argv','["cmd.exe"]'],s.env);time.sleep(.3)
  second=get_status(s.env)['space'];run_cli(['do','space.select','--id',before],s.env);time.sleep(.3)
  interactions.append({'test':'native-space-switch-after-zoom','otherSpace':second,'pass':get_status(s.env)['space']==before})
  (out/'interaction-results.json').write_text(json.dumps(interactions,indent=2))
  # Narrow/tall then short window without remount.
  zoom(s,.7);run_cli(['do','layout.resize','--id','sidebar','--px','350'],s.env)
  user32.MoveWindow(s.hwnd,20,10,1100,1000,True);time.sleep(.3);control(s,view='world',camera=.25);capture('world',350,.7,.25,'-tall')
  user32.MoveWindow(s.hwnd,20,10,1100,520,True);time.sleep(.3);capture('world',350,.7,.25,'-short')
  (out/'measurements.json').write_text(json.dumps(rows,indent=2))
  frames=[]
  for row in rows:
   if row['sidebarLayoutWidth']==widths[0] and row['view']=='world' and row['requestedCamera']==.25:
    im=Image.open(out/row['screenshot']).convert('RGB');im.thumbnail((900,650));frames.append(im)
  if frames:
   # Equal canvas retains the whole window at all application zoom levels.
   canvases=[]
   for im in frames:
    canvas=Image.new('RGB',(900,650),'#171326');canvas.paste(im,(0,0));canvases.append(canvas)
   canvases[0].save(out/'native-zoom-demo.gif',save_all=True,append_images=canvases[1:],duration=650,loop=0)
  if not a.allow_seams:assert all(not r.get('internalBackgroundSeams',{}).get('seams') for r in rows), 'Internal background seam detected'
  assert all(not r['errors'] for r in rows)
  assert all(r['pass'] for r in interactions), 'Interaction check failed; see interaction-results.json'
  assert all(r.get('projectionMatchesCallback',True) for r in rows), 'Projection mismatch'
  assert all(r.get('renderedRightEdge',{}).get('noLargeBlankRectangle',True) for r in rows), 'Rendered blank rectangle or interrupted native view'
 finally:s.close()
 return 0
if __name__=='__main__':raise SystemExit(main())
