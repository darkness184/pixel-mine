"""Run matched isolated RC.5 and Phase 24 endurance profiles.

Thirty one-minute samples follow warm-up. One process per profile gives
unique disposable sockets and OSC fixture events. No real provider is used.
"""
import argparse
import ctypes
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from unittest.mock import patch

from PIL import Image
import optimized_world as runner
from metrics import ProcessCounter, reserve_output, sample_process
from win32_driver import get_status, user32
from visibility_probe import VisibilityRun, os_state, measure
import visibility_probe
from metrics import classify_capture

ROOT=Path(__file__).resolve().parents[3]
ARCHIVES={
    'rc5': ('dist/pixel-mine-v0.1.0-rc.5.zip','83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871'),
    'phase24': ('scratch/phase24c/package-final/pixel-mine-24c.zip','85DD04C45710FE139AF3B6BD16F3DC8E70DC73B55A6318479BB7228728769474'),
}
SCENARIOS={'cards8':('cards',8),'world8':('world',8),'world16':('world',16)}
AGGREGATE="""
function __vdEvent(name,extra=null){
 const p=globalThis.__vd??={events:[]};
 const counts=p.counts??={};
 const key=(name==='notify'||name==='close')?name+':'+extra:name;
 counts[key]=(counts[key]??0)+1;
 if(name==='ore'&&p.events.length<64)p.events.push([Date.now(),name,extra]);
}
"""

class EnduranceRun(VisibilityRun):
    def action(self, **args):
        path = self.s.home / 'bench-output.json'
        path.unlink(missing_ok=True)
        (self.s.home / 'bench-input.json').write_text(json.dumps(args), encoding='utf-8')
        self.cli('do', 'mod.open', '--name', 'benchmark-24a')
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            try:
                data = json.loads(path.read_text(encoding='utf-8'))
            except (FileNotFoundError, json.JSONDecodeError):
                time.sleep(.04)
                continue
            if 'error' in data:
                raise RuntimeError(data['error'])
            if 'mod-benchmark-24a' not in get_status(self.s.env).get('overlays', []):
                return data
            time.sleep(.04)
        raise RuntimeError('Auxiliary output or close barrier did not settle')

    def launch_runtime(self):
        source=self.agent.read_text(encoding='utf-8')
        source=source.replace('emit(sys.argv[1])',"emit('done' if sys.argv[1]=='error' else sys.argv[1])")
        self.agent.write_text(source,encoding='utf-8')
        setup=runner.SETUP.replace('effects:h.effectPreferences()',"""counts:globalThis.__vd?.counts??{},
 actorStates:[...world.actors.values()].map(x=>({key:x.key,state:x.state,workplace:x.workplace,x:x.x,y:x.y})),
 effects:h.effectPreferences()""")
        with patch.object(runner,'SETUP',setup), patch.object(visibility_probe,'PROBE',AGGREGATE):
            super().launch_runtime()

def signal(run,index,status):
    (run.s.work/f'state-{index}.txt').write_text(status,encoding='utf-8')
    kernel=ctypes.windll.kernel32
    kernel.OpenEventW.restype=ctypes.c_void_p
    kernel.SetEvent.argtypes=[ctypes.c_void_p]
    kernel.CloseHandle.argtypes=[ctypes.c_void_p]
    handle=kernel.OpenEventW(2,False,f'Local\\pm24a-{os.getpid()}-{index}')
    if not handle:
        raise RuntimeError('Disposable status fixture event unavailable')
    try:
        if not kernel.SetEvent(handle):
            raise RuntimeError('Fixture event failed')
    finally:
        kernel.CloseHandle(handle)

def capture(run,directory,name,view):
    path=directory/(name+'.png')
    run.cli('shot',path)
    with Image.open(path) as image:
        return classify_capture(image,run.s.dpi_scale,view)

def save(path,data):
    pending=path.with_suffix('.tmp')
    pending.write_text(json.dumps(data,indent=2)+'\n',encoding='utf-8')
    pending.replace(path)

def worker(output,variant,scenario,minutes,interval):
    archive,digest=ARCHIVES[variant]
    archive=ROOT/archive
    assert hashlib.sha256(archive.read_bytes()).hexdigest().upper()==digest
    reserve_output(output)
    package=runner.verified_extract(archive,output/'extracted')
    view,count=SCENARIOS[scenario]
    run=EnduranceRun(output/'session',package,'e'+variant[0]+scenario,status_events=True)
    evidence={'variant':variant,'scenario':scenario,'archiveSha256':digest,'minutesRequested':minutes,
        'sampleSecondsRequested':interval,'dpi':run.s.dpi_scale,'desktop':run.cli('--version'),
        'core':subprocess.check_output(['hc','--version'],text=True).strip(),'checks':[],'windows':[]}
    path=output/'result.json'
    try:
        run.action(view='cards')
        run.grow(count)
        run.action(view=view)
        evidence['startupCapture']=capture(run,output,'startup',view)
        time.sleep(15)
        previous=run.action(resetVisibility=True)
        evidence['warm']=previous
        evidence['baselineTerminalIds']=sorted((r['address'],r['pane'],r['space']) for r in previous['rows'])
        started=time.monotonic()
        evidence['startEpoch']=time.time()
        for minute in range(1,minutes+1):
            # Native OSC fixture events keep business state live without typing into a pane.
            requested='blocked' if minute%2 else 'working'
            signal(run,0,requested)
            metrics=sample_process(run.s.proc.pid,interval,1,run.s.hwnd)
            now=run.action()
            status=get_status(run.s.env)
            counts={k:v-previous.get('counts',{}).get(k,0) for k,v in now.get('counts',{}).items()}
            ids=sorted((r['address'],r['pane'],r['space']) for r in now['rows'])
            item={'minute':minute,'elapsed':time.monotonic()-started,'metrics':metrics,'counts':counts,
                'hostActive':now['active'],'os':os_state(run.s.hwnd),'clock':now['clock'],
                'statusObserved':any(r['status']==requested and r['address']==evidence['baselineTerminalIds'][0][0] for r in now['rows']),
                'requestedStatus':requested,'terminalIdentitiesPreserved':ids==[tuple(x) for x in evidence['baselineTerminalIds']],
                'workers':now['currentAgents'],'actors':now['actors'],'visibleActors':now['visibleActors'],
                'actorStates':now['actorStates'],'retained':now['retained'],'errors':status['errors']}
            if minute%5==0 or minute in (1,minutes):
                item['capture']=capture(run,output,f'minute-{minute:02}',view)
            evidence['windows'].append(item)
            previous=now
            save(path,evidence)
            print(variant,scenario,minute,counts.get('renderReturned',0),flush=True)
        evidence['steadySeconds']=time.monotonic()-started
        # Keep the endurance phase stable. Run state changes immediately afterwards.
        for mode in ('world','cards','world','cards','world'):
            run.action(view=mode)
            time.sleep(1)
            state=run.action()
            evidence['checks'].append({'check':'view-switch','mode':mode,'state':state})
        prior=get_status(run.s.env)['space']
        pane=run.action()['rows'][0]['pane']
        run.cli('do','pane.focus','--pane',pane)
        evidence['checks'].append({'check':'native-pane-focus','expected':pane,'actual':get_status(run.s.env).get('focused_pane')})
        # Use the proven scoped OSC fixture, with a unique event for the additional terminal.
        task=run.s.work/f'state-{count}.txt'
        argv=[sys.executable,str(run.agent),'idle',f'Local\\pm24a-{os.getpid()}-{count}',str(task)]
        run.cli('do','space.new','--name','Endurance disposable secondary','--folder',run.s.work,'--argv',json.dumps(argv))
        secondary=get_status(run.s.env)['space']
        for space in (prior,secondary,prior,secondary):
            run.cli('do','space.select','--id',space)
            time.sleep(1)
            evidence['checks'].append({'check':'space-switch','expected':space,'actual':get_status(run.s.env)['space'],'state':run.action()})
        run.cli('do','space.close','--id',secondary,'--confirmed','true')
        run.cli('do','space.select','--id',prior)
        run.action(view='world',zoom=.65)
        evidence['checks'].append({'check':'camera-zoom','state':run.action()})
        run.cli('do','app.zoom_in')
        time.sleep(.6)
        evidence['checks'].append({'check':'application-zoom','status':get_status(run.s.env)})
        run.cli('do','app.zoom_reset')
        run.action(zoom=.5)
        evidence['visibility']=measure(run,'minimized-clock',16,6,start_clock=True,send_status=lambda:signal(run,0,'idle'))
        run.cli('do','layout.switch','--name','pixel-mine')
        time.sleep(2)
        evidence['afterRemount']=run.action()
        evidence['remountCapture']=capture(run,output,'remount','world')
        evidence['finalErrors']=get_status(run.s.env)['errors']
    except Exception as error:
        evidence['blocked']=str(error).replace(str(run.s.home),'<isolated-profile>')
    finally:
        save(path,evidence)
        user32.ShowWindow(run.s.hwnd,9)
        run.close()

class AppearanceRun(EnduranceRun):
    def launch_runtime(self):
        setup="import {theme,settings} from 'herdr';\n"+runner.SETUP
        setup=setup.replace('const h2=h.worldStage',"""if(a.reassign){
 const w=current[0];setShared('pixel-mine.pick.'+w.space+'.'+w.address,a.reassign);
 }
 const h2=h.worldStage""").replace('effects:h.effectPreferences()',"""themeState:{accent:theme().accent,dark:settings().dark},
 assignment:current[0]?shared('pixel-mine.pick.'+current[0].space+'.'+current[0].address):null,effects:h.effectPreferences()""")
        with patch.object(runner,'SETUP',setup):
            super().launch_runtime()

def appearance(output):
    reserve_output(output)
    results=[]
    for variant,(relative,digest) in ARCHIVES.items():
        archive=ROOT/relative
        assert hashlib.sha256(archive.read_bytes()).hexdigest().upper()==digest
        package=runner.verified_extract(archive,output/('extract-'+variant))
        run=AppearanceRun(output/variant,package,'ea'+variant[0],status_events=True)
        try:
            run.action(view='cards')
            run.grow(8)
            original=run.action()
            run.cli('do','app.theme','--name','pixel-mine-thunder')
            run.action(reassign='prism-hanfu')
            time.sleep(1)
            updated=run.action()
            light=capture(run,run.out,'theme-character','cards')
            run.action(view='world',effects=False,aura=False)
            time.sleep(1)
            disabled=run.action()
            run.action(effects=True,aura=True)
            resource_points=[]
            counter=ProcessCounter(run.s.proc.pid)
            try:
                for cycle in range(1,7):
                    for view in ('cards','world'):
                        run.action(view=view)
                        time.sleep(.4)
                    state=run.action()
                    resource_points.append({'cycle':cycle,**counter.read(),'retained':state['retained']})
            finally:
                counter.close()
            run.cli('do','layout.switch','--name','pixel-mine')
            time.sleep(2)
            restored=run.action()
            world=capture(run,run.out,'remount-effects','world')
            prior=get_status(run.s.env)['space']
            argv=[sys.executable,str(run.agent),'idle',f'Local\\pm24a-{os.getpid()}-8',str(run.s.work/'state-8.txt')]
            run.cli('do','space.new','--name','24E disposable removal test','--folder',run.s.work,'--argv',json.dumps(argv))
            secondary=get_status(run.s.env)['space']
            time.sleep(1)
            added=run.action()
            run.cli('do','space.close','--id',secondary,'--confirmed','true')
            run.cli('do','space.select','--id',prior)
            run.action(zoom=.65)
            run.cli('do','app.zoom_in')
            time.sleep(.6)
            zoom={'status':get_status(run.s.env),'camera':run.action()['camera']}
            run.cli('do','app.zoom_reset')
            run.action(zoom=.5)
            minimized=measure(run,'minimized-clock',16,6,start_clock=True,send_status=lambda:signal(run,0,'idle'))
            run.cli('do','layout.switch','--name','pixel-mine')
            time.sleep(2)
            remount=run.action()
            capture(run,run.out,'clock-status-remount','world')
            results.append({'variant':variant,'mechanism':'Native theme command, disposable shared assignment/effects fixture, native remount',
                'before':original,'afterChange':updated,'effectsDisabled':disabled,'afterRemount':restored,
                'cardsCapture':light,'worldCapture':world,'resourcePoints':resource_points,
                'secondarySpace':added,'zoom':zoom,'minimized':minimized,'afterFinalRemount':remount,
                'errors':get_status(run.s.env)['errors']})
        except Exception as error:
            results.append({'variant':variant,'blocked':str(error).replace(str(run.s.home),'<isolated-profile>')})
        finally:
            run.close()
        save(output/'appearance.json',results)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--worker',nargs=2)
    parser.add_argument('--minutes',type=int,default=30)
    parser.add_argument('--interval',type=float,default=60)
    parser.add_argument('--appearance-only',action='store_true')
    args=parser.parse_args()
    if args.worker:
        worker(args.output,*args.worker,args.minutes,args.interval)
        return
    if args.appearance_only:
        appearance(args.output)
        return
    reserve_output(args.output)
    processes=[]
    for scenario in SCENARIOS:
        for variant in ARCHIVES:
            key=variant+'-'+scenario
            with (args.output/(key+'.log')).open('x',encoding='utf-8') as log:
                process=subprocess.Popen([sys.executable,__file__,'--worker',variant,scenario,
                    '--output',str(args.output/key),'--minutes',str(args.minutes),'--interval',str(args.interval)],
                    stdout=log,stderr=log)
                processes.append((key,process))
            time.sleep(2)
    save(args.output/'processes.json',{name:p.pid for name,p in processes})
    for name,process in processes:
        print(name,process.wait(),flush=True)

if __name__=='__main__':
    main()
