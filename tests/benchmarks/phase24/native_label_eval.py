"""Native Task-scope A/B solver evaluation, no production runtime edits."""
import argparse,json,time,hashlib
from pathlib import Path
from native_baseline import NativeRun,verify_package
from metrics import summary
R=Path(__file__).resolve().parents[3]
JS="""import {View,div} from 'gpui-kit';import {appHome,readTextFile,writeTextFile,closeOverlay,props} from 'herdr';
import {layoutStageLabels as original} from './original.js';
import {layoutStageLabels as a} from './A-geometry.js';
import {layoutStageLabels as b} from './B-scalar.js';
import {layoutStageLabels as b2} from './B-check-first.js';
import {layoutStageLabels as c} from './candidate.js';
export default class Eval extends View{
 init(_,cx){cx.spawn(async()=>{let out;try{const p=JSON.parse(await readTextFile(appHome()+'/eval-input.json'));const f=p.fixture;const workers=new Map(f.workers),options={...f.options,previousLabels:new Map(f.options.previousLabels??[])};
 const fn={original,a,b,b2,c}[p.variant];const times=[],search=[];let result;
 for(let i=0;i<2;i++){globalThis.__b2Search={calls:0,ms:0};const t=performance.now();result=fn(f.projected,workers,options);times.push(performance.now()-t);search.push({...globalThis.__b2Search});}
 globalThis.__b2Expected??={};const encoded=JSON.stringify([...result]);if(p.variant==='original')globalThis.__b2Expected[p.index]=encoded;
 out={timesMs:times,equal:globalThis.__b2Expected[p.index]===encoded,labels:result.size,scope:'Native Task, two individual calls; not Render or presented FPS'};
 if(p.collisionProfile)out.privateTryPlace=search;
 }catch(e){out={error:String(e)}}await writeTextFile(appHome()+'/eval-output.json',JSON.stringify(out));closeOverlay(props().overlay);});}render(){return div();}}
"""
class EvalRun(NativeRun):
 def __init__(self,out,variants,candidate,collision=False):self.variants=variants;self.candidate=candidate;self.collision=collision;super().__init__(out,label='b2eval')
 def launch_runtime(self):
  p=self.s.home/'mods/label-eval';p.mkdir();(p/'mod.json').write_text('{"place":"none"}');(p/'main.js').write_text(JS,encoding='utf-8')
  for name in ['original','A-geometry','B-scalar','B-check-first','C-row-sweep','C-interval-jump','D-hud']:(p/(name+'.js')).write_bytes((self.variants/(name+'.mjs')).read_bytes())
  (p/'candidate.js').write_bytes((self.variants/(self.candidate+'.mjs')).read_bytes())
  if self.collision:
   for name in ['original.js','candidate.js']:
    file=p/name;source=file.read_text(encoding='utf-8');anchor='  const tryPlace = '
    assert anchor in source
    source=source.replace(anchor,'  let tryPlace = ',1);index=source.index('  for (const item of items) {',source.index('  let tryPlace = '))
    source=source[:index]+"  {const fn=tryPlace;tryPlace=(...args)=>{const t=performance.now();try{return fn(...args);}finally{globalThis.__b2Search.calls++;globalThis.__b2Search.ms+=performance.now()-t;}};}\n"+source[index:]
    file.write_text(source,encoding='utf-8',newline='\n')
  super().launch_runtime()
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--output',type=Path,required=True);ap.add_argument('--variants',type=Path,required=True);ap.add_argument('--candidate',default='D-hud');ap.add_argument('--collision-profile',action='store_true');args=ap.parse_args();verify_package();n=EvalRun(args.output,args.variants,args.candidate,args.collision_profile)
 (args.output/'variant-manifest.json').write_text(json.dumps({'candidate':args.candidate,'privateScopeInstrumentation':args.collision_profile,'mapping':{'original':'original.mjs','c':args.candidate+'.mjs'},'sha256':{p.name:hashlib.sha256(p.read_bytes()).hexdigest().upper() for p in args.variants.glob('*.mjs')},'nativeModules':{p.name:hashlib.sha256(p.read_bytes()).hexdigest().upper() for p in (n.s.home/'mods/label-eval').glob('*.js')}},indent=2)+'\n',encoding='utf-8',newline='\n')
 try:
  fixtures=json.loads((R/'tests/fixtures/phase24b2/native-label-inputs.json').read_text(encoding='utf-8'))['cases'];rows=[]
  for index,f in enumerate(fixtures):
   for repeat in range(6):
    for variant in ['original','c']:
     out=n.s.home/'eval-output.json'
     if out.exists():out.unlink()
     (n.s.home/'eval-input.json').write_text(json.dumps({'fixture':f['input'],'index':index,'variant':variant,'collisionProfile':args.collision_profile}),encoding='utf-8');n.cli('do','mod.open','--name','label-eval')
     for _ in range(200):
      if out.exists():break
      time.sleep(.04)
     else:raise RuntimeError('Native evaluation transport timeout')
     data=json.loads(out.read_text(encoding='utf-8'));assert 'error' not in data,data;assert data['equal'],data
     time.sleep(.15)
     if repeat:rows.append({'fixture':index,'variant':variant,**data})
     (args.output/'results.json').write_text(json.dumps(rows,indent=2)+'\n',encoding='utf-8')
   print(json.dumps({'fixture':index,'timings':{v:summary([t for row in rows if row['fixture']==index and row['variant']==v for t in row['timesMs']]) for v in ['original','c']}}),flush=True)
 finally:n.close()
if __name__=='__main__':main()
