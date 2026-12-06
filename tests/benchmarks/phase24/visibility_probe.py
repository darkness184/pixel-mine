"""Measure visibility transitions externally against a disposable Herdr window."""
import argparse
import ctypes
import hashlib
import json
import os
import re
import time
from pathlib import Path
from unittest.mock import patch

import optimized_world as runner
from native_baseline import NativeRun
from metrics import reserve_output, sample_process, classify_capture
from win32_driver import user32, get_status
from PIL import Image

SHA = '85DD04C45710FE139AF3B6BD16F3DC8E70DC73B55A6318479BB7228728769474'
PROBE = """
function __vdEvent(name, extra=null) {
 const p=globalThis.__vd??={events:[]};
 if(p.events.length<6000)p.events.push([Date.now(),name,extra]);
}
"""

class VisibilityRun(runner.OptimizedRun):
    def __init__(self, out, package, label, status_events=False, **options):
        if status_events:
            self.slim = False
            self.population = 'mixed'
            NativeRun.__init__(self, out, label=label, package=package, status_events=True)
        else:
            super().__init__(out, package, label, **options)

    def launch_runtime(self):
        root=self.s.home/'mods/pixel-mine'
        for file in ('main.js','scene.js','chibi-sprites.js','world-work-art.js'):
            path=root/file
            code=path.read_text(encoding='utf-8')
            if file=='main.js':
                code=re.sub(r'(this\._cx|\bcx2?\b|\bctx\b)\.notify\(\)',
                            r"(__vdEvent('notify',this?.part),\1.notify())",code)
                for start,name in [
                    ("this.clockTimer = cx.timer.every(500, cx => {","clockTimer"),
                    ("this.quotaTimer = cx.timer.every(15000, cx => {","quotaTimer"),
                    ("this.animationTimer = cx.timer.after(wait, cx => {","animationTimer"),
                ]:
                    assert start in code
                    code=code.replace(start,start+f"__vdEvent('{name}',this.part);",1)
                for start,name in [('refreshCrew(cx) {','crewRefresh'),('refreshQuota(cx) {','quotaRefresh'),('async close() {','close')]:
                    assert start in code
                    code=code.replace(start,start+f"__vdEvent('{name}',this.part);",1)
                code+="""
{const render=Mine.prototype.render;
 Mine.prototype.render=function(cx) {
   if(this.part!=='mine')return render.call(this,cx);
   __vdEvent('renderEntered',this.viewMode);
   const node=render.call(this,cx);
   __vdEvent('renderReturned',this.viewMode);
   return node;
 };
 const update=Mine.prototype.update;
 Mine.prototype.update=function(...args) {
   const prior=this.clock?.ore;
   const result=update.apply(this,args);
   if(this.clock?.ore!==prior)__vdEvent('ore', {ore:this.clock?.ore,part:this.part,phase:this.clock?.phase});
   return result;
 };
}
"""
            else:
                functions={'scene.js':['minerPortrait','worldStageScene'],
                           'chibi-sprites.js':['spriteFrame','atlasSprite'],
                           'world-work-art.js':['computeWorkingAuraLayout']}[file]
                for fn in functions:
                    code+=f"\n{{const original={fn};{fn}=function(...args){{__vdEvent('{fn}');return original(...args);}};}}\n"
            path.write_text(code+PROBE,encoding='utf-8')
        setup=runner.SETUP.replace('const h2=h.worldStage',"""if(a.resetVisibility)globalThis.__vd={events:[]};
 if(a.startClock){h.clock={phase:'Focus',state:'ready',remaining:3000,deadline:null,ore:0};h.update('start',Date.now());}
 const h2=h.worldStage""").replace('effects:h.effectPreferences()',
    "clock:h.clock,events:globalThis.__vd?.events??[],api:{focus:typeof window.is_window_active,minimized:typeof window.is_minimized,visible:typeof window.is_visible,occluded:typeof window.is_occluded},effects:h.effectPreferences()")
        with patch.object(runner,'SETUP',setup):
            super().launch_runtime()

def os_state(hwnd):
    return {'iconic':bool(user32.IsIconic(hwnd)), 'visibleStyle':bool(user32.IsWindowVisible(hwnd)),
            'foreground':user32.GetForegroundWindow()==hwnd}

def measure(run, name, seconds, os_command=None, start_clock=False, send_status=None):
    run.action(resetVisibility=True,startClock=start_clock)
    if os_command is not None:
        user32.ShowWindow(run.s.hwnd,os_command)
    time.sleep(.2)
    start=time.time_ns()//1_000_000
    before=os_state(run.s.hwnd)
    if send_status:
        send_status()
    metrics=sample_process(run.s.proc.pid,seconds,.25,run.s.hwnd)
    end=time.time_ns()//1_000_000
    after=os_state(run.s.hwnd)
    restore=None
    if os_command is not None:
        restore=time.time_ns()//1_000_000
        user32.ShowWindow(run.s.hwnd,9)
        run.foreground()
    data=run.action()
    capture=run.out/(name+'.png')
    run.cli('shot',capture)
    events=data.pop('events')
    window=[event for event in events if start<=event[0]<=end]
    counts={}
    for _,event,value in window:
        key=event if event not in ('notify','clockTimer') else f'{event}:{value}'
        counts[key]=counts.get(key,0)+1
    first=next((event[0]-restore for event in events if restore is not None and event[0]>=restore and event[1]=='renderReturned'),None)
    status=get_status(run.s.env)
    return {'name':name,'startMs':start,'endMs':end,'restoreMs':restore,'osBefore':before,'osAfter':after,
            'events':events,'counts':counts,'metrics':metrics,'firstObservedRenderReturnAfterRestoreMs':first,
            'clockCompletionsInWindow':[e for e in window if e[1]=='ore'],'host':data,'errors':status['errors'],
            'capture':classify_capture(Image.open(capture),run.s.dpi_scale,data['view'])}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--archive',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--status-only',action='store_true')
    args=parser.parse_args()
    assert hashlib.sha256(args.archive.read_bytes()).hexdigest().upper()==SHA
    reserve_output(args.output)
    package=runner.verified_extract(args.archive,args.output/'extracted')
    rows=[]
    if args.status_only:
        run=VisibilityRun(args.output/'status',package,'vdstatus',status_events=True)
        try:
            run.action(view='cards')
            original=run.grow(1)
            def send_status():
                (run.s.work/'state-0.txt').write_text('blocked',encoding='utf-8')
                kernel=ctypes.windll.kernel32
                kernel.OpenEventW.restype=ctypes.c_void_p
                kernel.SetEvent.argtypes=[ctypes.c_void_p]
                kernel.CloseHandle.argtypes=[ctypes.c_void_p]
                handle=kernel.OpenEventW(2,False,f'Local\\pm24a-{os.getpid()}-0')
                if not handle:
                    raise RuntimeError('Disposable fixture event unavailable')
                try:
                    if not kernel.SetEvent(handle):
                        raise RuntimeError('Cannot signal disposable status fixture')
                finally:
                    kernel.CloseHandle(handle)
            result=measure(run,'status-minimized',6,6,start_clock=True,send_status=send_status)
            result['beforeRows']=original['rows']
            run.cli('do','layout.switch','--name','pixel-mine')
            time.sleep(2)
            remounted=run.action()
            run.cli('shot',run.out/'remount.png')
            result['afterRemount']={key:remounted[key] for key in ('clock','rows','view','camera')}
            (args.output/'status.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
        finally:
            user32.ShowWindow(run.s.hwnd,9)
            run.close()
        return
    for count in (1,8,16):
        for trial in range(1,4 if count==1 else 2):
            label=f'v{count}t{trial}'
            run=VisibilityRun(args.output/label,package,label,population='working')
            try:
                run.action(view='cards')
                run.grow(count)
                for view in ('cards','world'):
                    run.action(view=view)
                    run.foreground()
                    time.sleep(2)
                    for state,seconds,command in [('visible',4,None),('minimized',16 if count==1 and trial==1 else 5,6),('hidden',5,0)]:
                        row=measure(run,view+'-'+state,seconds,command,start_clock=(state=='minimized'))
                        rows.append({'count':count,'trial':trial,'view':view,'state':state,'dpi':run.s.dpi_scale,**row})
                        (args.output/'results.json').write_text(json.dumps(rows,indent=2)+'\n',encoding='utf-8')
                        print(label,view,state,row['counts'],flush=True)
            except Exception as e:
                rows.append({'count':count,'trial':trial,'blocked':str(e).replace(str(run.s.home),'<isolated-profile>')})
                (args.output/'results.json').write_text(json.dumps(rows,indent=2)+'\n',encoding='utf-8')
                print(label,rows[-1]['blocked'],flush=True)
            finally:
                user32.ShowWindow(run.s.hwnd,9)
                run.close()

if __name__=='__main__':
    main()
