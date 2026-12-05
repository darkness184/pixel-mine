import {performance} from 'node:perf_hooks';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {captured,decode,synthetic} from '../../fixtures/phase24b2/fixtures.mjs';
const directory=process.argv[2];if(!directory)throw Error('Supply generated variant directory');
const names=process.argv.includes('--production')?['original','production']:['original','A-geometry','B-scalar','B-check-first','C-row-sweep','C-interval-jump','D-hud'];
const modules=new Map();for(const name of names)modules.set(name,await import(pathToFileURL(resolve(name==='production'?'mods/pixel-mine/world-ui-layout.js':directory+'/'+name+'.mjs'))));
const fixtures=[...captured.map((c,i)=>({name:'captured-'+i,...decode(c.input)})),...[1,8,16,20,24,28,32,64].map(n=>({name:'cluster-'+n,...synthetic(n,242002,'overlap','minimal')}))];
const percentile=(a,p)=>{const s=[...a].sort((a,b)=>a-b),x=(s.length-1)*p;return s[Math.floor(x)]+(s[Math.ceil(x)]-s[Math.floor(x)])*(x-Math.floor(x));};
const rows=[];
for(const f of fixtures){
 const expected=modules.get('original').layoutStageLabels(f.projected,f.workers,f.options);
 for(const name of names){
  const fn=modules.get(name).layoutStageLabels;assert.deepEqual([...fn(f.projected,f.workers,f.options)],[...expected],f.name+' '+name);
  for(let i=0;i<40;i++)fn(f.projected,f.workers,f.options);
  const samples=[];for(let i=0;i<100;i++){const t=performance.now();fn(f.projected,f.workers,f.options);samples.push(performance.now()-t);}
  rows.push({fixture:f.name,agents:f.projected.length,variant:name,medianMs:percentile(samples,.5),p95Ms:percentile(samples,.95),maxMs:Math.max(...samples),samplesMs:samples});
 }
}
const results={node:process.version,evidence:'100 individually timed calls after40 warm-ups; Node V8 is not native QuickJS or presented FPS.',rows};
writeFileSync(directory+'/timings'+(names.includes('production')?'-production':'')+'.json',JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(rows.map(({samplesMs,...r})=>r),null,2));
if(names.includes('production')){
 const ratios=rows.filter(r=>r.variant==='production'&&r.fixture.startsWith('captured')).map(r=>1-r.medianMs/rows.find(b=>b.variant==='original'&&b.fixture===r.fixture).medianMs);
 console.log('Dense Node median reduction (native VM target is evaluated separately)',ratios);
}
