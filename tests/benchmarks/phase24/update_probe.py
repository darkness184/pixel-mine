"""Count native redraw calls and preparation work in disposable profiles."""
import argparse
import hashlib
import json
import re
import time
from pathlib import Path
from unittest.mock import patch

import optimized_world as runner
from metrics import reserve_output, sample_process, summary, classify_capture
from win32_driver import get_status
from PIL import Image

class UpdateRun(runner.OptimizedRun):
    def launch_runtime(self):
        base = self.s.home / 'mods'
        for name in ('pixel-mine/main.js','pixel-mine/scene.js','pixel-mine/tabs-bar.js','pixel-mine-spaces/main.js'):
            file = base / name
            source = file.read_text(encoding='utf-8')
            lines = source.splitlines()
            for i, line in enumerate(lines):
                lines[i] = re.sub(r'(this\._cx|\bcx2?\b|\bctx\b)\.notify\(\)',
                                  lambda match: f"__pmCount('{name}:{i+1}',{match[1]},this.part)",
                                  line)
            source = '\n'.join(lines)
            source += """
function __pmCount(source, cx, part) {
 const p=globalThis.__updateProbe??={requests:{},modelReads:0,fxSync:0,entered:0,returned:0,times:[],frameChanges:0};
 const key=(part??'other')+':'+source;
 p.requests[key]=(p.requests[key]??0)+1;
 cx.notify();
}
"""
            if name == 'pixel-mine/main.js':
                source = source.replace('if (labels) {','if (labels) { if(globalThis.__updateProbe)globalThis.__updateProbe.modelReads++;',1)
                source = source.replace('this.skillVFX.sync(effectScope);','{ if(globalThis.__updateProbe)globalThis.__updateProbe.fxSync++;this.skillVFX.sync(effectScope); }')
                source += """
{const original=Mine.prototype.render;
 Mine.prototype.render=function(cx){
   const p=globalThis.__updateProbe;
   if(!p||this.part!=='mine')return original.call(this,cx);
   p.entered++;const t=performance.now();
   const node=original.call(this,cx);p.returned++;
   if(p.times.length<2048)p.times.push(performance.now()-t);
   const anim=[...this.animation.characters.values()].map(a=>a.state+':'+a.frame).join('|');
   if(anim!==p.lastAnim){p.lastAnim=anim;p.frameChanges++;}
   return node;
 };
}
"""
            # Module helper callbacks in scene.js have no view receiver.
            file.write_text(source.replace(',this.part)',',this?.part)'),encoding='utf-8')
        setup = runner.SETUP.replace('const h2=h.worldStage',"""if(a.clearUpdates)globalThis.__updateProbe={requests:{},modelReads:0,fxSync:0,entered:0,returned:0,times:[],frameChanges:0};
 const h2=h.worldStage""").replace('effects:h.effectPreferences()','updates:globalThis.__updateProbe,effects:h.effectPreferences()')
        with patch.object(runner,'SETUP',setup):
            super().launch_runtime()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--control',type=Path,required=True)
    parser.add_argument('--candidate',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    reserve_output(args.output)
    packages={label:runner.verified_extract(archive,args.output/('package-'+label))
              for label,archive in [('control',args.control),('candidate',args.candidate)]}
    (args.output/'archives.json').write_text(json.dumps({p.name:hashlib.sha256(p.read_bytes()).hexdigest().upper()
        for p in (args.control,args.candidate)},indent=2))
    rows=[]
    for count in (8,1,16):
        for trial in range(1,4 if count==8 else 2):
            for variant,package in packages.items():
                label=f"{'b' if variant == 'control' else 'c'}{count}t{trial}"
                population='working' if trial==2 else 'idle'
                run=UpdateRun(args.output/label,package,label,population=population)
                try:
                    run.action(view='cards')
                    run.grow(count)
                    for view in ('cards','world'):
                        run.action(view=view)
                        run.foreground()
                        time.sleep(3)
                        run.action(clearUpdates=True)
                        metrics=sample_process(run.s.proc.pid,4,.2,run.s.hwnd)
                        data=run.action()
                        image=run.out/(view+'.png')
                        run.cli('shot',image)
                        u=data['updates'];u['timings']=summary(u['times'])
                        rows.append({'variant':variant,'count':count,'trial':trial,'population':population,
                            'view':view,'dpi':run.s.dpi_scale,'nativeAgents':data['currentAgents'],'actors':data['actors'],
                            'visibleActors':data['visibleActors'],'active':data['active'],'metrics':metrics,
                            'updates':u,'capture':classify_capture(Image.open(image),run.s.dpi_scale,view),
                            'errors':get_status(run.s.env)['errors']})
                except Exception as e:
                    rows.append({'variant':variant,'trial':trial,'count':count,'blocked':str(e).replace(str(run.s.home),'<isolated-profile>')})
                finally:
                    run.close()
                (args.output/'results.json').write_text(json.dumps(rows,indent=2)+'\n',encoding='utf-8')
                print(label,rows[-1].get('blocked','recorded'),flush=True)

if __name__=='__main__':
    main()
