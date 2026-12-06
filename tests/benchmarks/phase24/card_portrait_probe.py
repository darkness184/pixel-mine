"""Disposable Cards portrait deferral experiment. Uses last-layout geometry."""
import argparse
import hashlib
import json
import time
from pathlib import Path
from unittest.mock import patch

import optimized_world as runner
from metrics import reserve_output, sample_process, summary
from win32_driver import post_wheel, get_status

SHA = '633760F42B247B40050FCDC5D16928DF4F16D37B476C5F6C6E8F29BA4E1150FA'

class CardRun(runner.OptimizedRun):
    def __init__(self, out, package, label, defer, population):
        self.defer = defer
        super().__init__(out, package, label, population=population)

    def launch_runtime(self):
        base = self.s.home / 'mods/pixel-mine'
        main = base / 'main.js'
        text = main.read_text(encoding='utf-8')
        text = text.replace('    this.part = part;', '''    this.part = part;
    if(part==='mine')globalThis.__cardProbe={handle:ScrollHandle.new(),heights:[],render:[],entered:0,returned:0,cards:0,portraits:0};''', 1)
        text = text.replace('portrait: minerPortrait(character.id, this.animation, key, grid.hero ? 96 : 80, this.interactions?.decorationsFor(key)),',
                            'portrait: globalThis.__cardProbe.show ? minerPortrait(character.id, this.animation, key, grid.hero ? 96 : 80, this.interactions?.decorationsFor(key)) : null,', 1)
        text += """
{const original=Mine.prototype.render;
 Mine.prototype.render=function(cx){
   const p=globalThis.__cardProbe;
   if(!p||this.part!=='mine'||this.viewMode==='world')return original.call(this,cx);
   p.entered++;const t=performance.now();
   const node=original.call(this,cx);p.returned++;
   if(p.render.length<2048)p.render.push(performance.now()-t);
   return node;
 };
}
"""
        main.write_text(text, encoding='utf-8')
        card = base / 'card-view.js'
        text = card.read_text(encoding='utf-8')
        text = text.replace('.pb(2).child(portrait)', '.pb(2).when(!!portrait, el=>el.child(portrait))')
        text = text.replace("  return v_flex().id('miner-grid')", """  const p=globalThis.__cardProbe;
  const key=JSON.stringify([layout.columns,layout.cellWidth,workers.map(w=>[w.space,w.address]),settings().zoom]);
  if(p.key!==key){p.key=key;p.heights=[];p.generation=(p.generation??0)+1;}
  const offset=p.handle.offset().y, height=p.handle.viewport_size().height;
  const rows=cardRows(workers,layout.columns);
  const ready=height>0 && rows.every((_,i)=>Number.isFinite(p.heights[i]));
  let top=0;
  p.lastRows=[];
  return v_flex().track_scroll(p.handle).id('miner-grid')""", 1)
        text = "import { settings } from 'herdr';\n" + text
        text = text.replace('.children(cardRows(workers, layout.columns).map(row => {', '''.children(rows.map((row,rowIndex) => {
      const bottom=top+(p.heights[rowIndex]??0);
      const overscan=160;
      const show=!DEFER || !ready || bottom>=offset-overscan && top<=offset+height+overscan;
      p.lastRows.push({top,bottom,show});
      top=bottom+CARD_GAP;''')
        text = text.replace('return h_flex().flex_none().items_stretch().gap(CARD_GAP).children(row.map((worker, index) =>\n        renderCard(worker, { limits: limits[index], headingSlots, model: models[index], showModelSlot })));',
        '''return h_flex().id('card-probe-row-'+p.generation+'-'+rowIndex).flex_none().items_stretch().gap(CARD_GAP)
        .on_size_change((size,cx)=>{
          if(p.key!==key||!Number.isFinite(size.height)||size.height<=0)return;
          const logical=size.height/(settings().zoom||1);
          if(p.heights[rowIndex]!==logical){p.heights[rowIndex]=logical;cx.notify();}
        })
        .children(row.map((worker, index) => {
          p.cards++;p.show=show;if(show)p.portraits++;
          return renderCard(worker, { limits: limits[index], headingSlots, model: models[index], showModelSlot });
        }));''')
        assert 'p.cards++' in text
        card.write_text(text.replace('!DEFER', '!'+str(self.defer).lower()), encoding='utf-8')
        setup = runner.SETUP.replace('const h2=h.worldStage', '''const p=globalThis.__cardProbe;
 if(a.reveal!=null)p.handle.scroll_to_item(a.reveal);
 if(a.clearCards){p.entered=0;p.returned=0;p.cards=0;p.portraits=0;p.render=[];}
 const h2=h.worldStage''').replace('effects:h.effectPreferences()', '''cards:{entered:p.entered,returned:p.returned,cards:p.cards,portraits:p.portraits,render:p.render,
  rows:p.lastRows,offset:p.handle.offset(),viewport:p.handle.viewport_size(),content:p.handle.content_size()},effects:h.effectPreferences()''')
        with patch.object(runner, 'SETUP', setup):
            super().launch_runtime()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--archive',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--counts',default='32,1,8,16')
    parser.add_argument('--trials',type=int,default=3)
    args=parser.parse_args()
    assert hashlib.sha256(args.archive.read_bytes()).hexdigest().upper()==SHA
    reserve_output(args.output)
    package=runner.verified_extract(args.archive,args.output/'extracted')
    results=[]
    for count in map(int,args.counts.split(',')):
        for trial in range(1,(args.trials if count==32 else 1)+1):
            for defer in (False,True):
                label=f'c{int(defer)}n{count}t{trial}'
                population='working' if trial==2 else 'idle'
                out=args.output/label
                run=CardRun(out,package,label,defer,population)
                try:
                    run.action(view='cards')
                    run.grow(count)
                    time.sleep(2)
                    stages=[]
                    for stage in ('top','middle','bottom'):
                        if stage=='middle':run.action(reveal=max(0,(count//2-1)//2))
                        if stage=='bottom':run.action(reveal=max(0,(count-1)//2))
                        time.sleep(.5)
                        run.foreground()
                        run.action(clearCards=True)
                        metrics=sample_process(run.s.proc.pid,2,.2,run.s.hwnd)
                        snapshot=run.action()
                        card=snapshot['cards']
                        card['timings']=summary(card['render'])
                        run.cli('shot',out/(stage+'.png'))
                        stages.append({'stage':stage,'snapshot':card,'metrics':metrics,'hostActive':snapshot['active'],'errors':get_status(run.s.env)['errors']})
                    post_wheel(run.s.hwnd,350,650,notches=80)
                    run.cli('shot',out/'jump.png')
                    results.append({'count':count,'trial':trial,'defer':defer,'population':population,'dpi':run.s.dpi_scale,'stages':stages,'jump':run.action()['cards']})
                except Exception as error:
                    results.append({'count':count,'trial':trial,'defer':defer,'blocked':str(error).replace(str(run.s.home),'<isolated-profile>')})
                finally:
                    run.close()
                (args.output/'results.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf-8')
                print(label,results[-1].get('blocked','recorded'),flush=True)
if __name__=='__main__':
    main()
