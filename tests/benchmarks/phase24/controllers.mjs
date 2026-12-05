// Unchanged RC.5 pure-controller microbenchmarks. V8 != native QuickJS/GPU.
import {performance} from 'node:perf_hooks';
import {writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import assert from 'node:assert/strict';
import {projectAgentRegistry} from '../../../mods/pixel-mine-spaces/agent-registry.js';
import {crewFor} from '../../../mods/pixel-mine/crew.js';
import {layoutStageLabels,computeWorldHudBounds} from '../../../mods/pixel-mine/world-ui-layout.js';
import {WorldMotion2D} from '../../../mods/pixel-mine/world-motion-2d.js';
import {computeCameraTransform} from '../../../mods/pixel-mine/world-camera.js';
import {computeBackgroundLayout,computeIslandPanoramaPlacement} from '../../../mods/pixel-mine/world-background.js';
import {computeWorkingAuraLayout} from '../../../mods/pixel-mine/world-work-art.js';

const ids=['thunder','golden','amber','lavender','sakura','nao-star','luna-moon','prism-hanfu'];
const statuses=['working','idle','blocked','error'];
const percentile=(v,p)=>{const a=[...v].sort((a,b)=>a-b),x=(a.length-1)*p/100;return a[Math.floor(x)]+(a[Math.ceil(x)]-a[Math.floor(x)])*(x-Math.floor(x));};
let sink=0;
function fixture(n,multi=false){
 const groups=Math.min(multi?4:1,n);
 const spaces=Array.from({length:groups},(_,i)=>({id:'s'+i,machine:null,active:i===0,tabs:[]}));
 const agents=Array.from({length:n},(_,i)=>{const s=spaces[i%groups],tab='tab'+i;s.tabs.push({id:tab});return {space:s.id,tab,pane:'p'+i,address:'t'+i,app:'pixelbench',status:statuses[i%4]};});
 const panes=agents.map(a=>({tab:a.tab,pane:a.pane,terminal:a.address}));
 const terminals=agents.map(a=>({address:a.address,state:'live'}));
 return {spaces,agents,panes,terminals,machines:[{name:null,layout:'ready'}]};
}
function registry(f){return projectAgentRegistry(f.spaces,f.agents,f.panes,f.terminals,f.machines,a=>({characterId:ids[Number(a.address.slice(1))%8],characterName:'Companion'}));}
function verifyFixtures(){
 for(const n of [1,8,16,32])for(const multi of [false,true]){
  const f=fixture(n,multi),groups=[...registry(f).values()];
  assert.equal(groups.length,Math.min(multi?4:1,n));
  assert.equal(new Set(groups.flatMap(g=>g.rows.map(r=>r.agentKey))).size,n);
  for(const g of groups)assert.deepEqual(g.rows.map(r=>r.terminalId),f.agents.filter(a=>a.space===g.spaceId).map(a=>a.address));
  assert.equal(crewFor(f.agents,'s0',f.panes,f.spaces[0].tabs).length,f.agents.filter(a=>a.space==='s0').length);
 }
}
verifyFixtures();
if(process.argv.includes('--fixtures-only')){console.log('8 fixture topologies: exact grouping, unique identity, native order and current-Space isolation verified');process.exit(0);}
function bench(name,n,fn,{iterations=500,batch=5}={}){
 for(let i=0;i<150;i++)sink+=Number(fn(i)!=null);
 const samples=[];
 for(let i=0;i<iterations;i++){const t=performance.now();for(let j=0;j<batch;j++)sink+=Number(fn(i*batch+j)!=null);samples.push((performance.now()-t)/batch);}
 return {name,agents:n,unit:'milliseconds per invocation, normalized batch average; percentiles across batches (individual calls only when batch=1)',warmupCalls:150,iterations,batch,medianMs:percentile(samples,50),p95Ms:percentile(samples,95),p99Ms:percentile(samples,99),maxMs:Math.max(...samples),rawSamplesMs:samples};
}
const results=[];
for(const n of [1,8,16,32]){
 const f=fixture(n),multi=fixture(n,true);assert.equal([...registry(multi).values()].flatMap(g=>g.rows).length,n);
 assert.equal(crewFor(f.agents,'s0',f.panes,f.spaces[0].tabs).length,n);
 results.push(bench('registry-single-space',n,()=>registry(f)));
 results.push(bench('registry-four-spaces',n,()=>registry(multi)));
 results.push(bench('current-space-crew',n,()=>crewFor(f.agents,'s0',f.panes,f.spaces[0].tabs)));
 const projected=Array.from({length:n},(_,i)=>({key:'k'+i,visible:true,screenX:45+(i%4)*96,screenY:75+Math.floor(i/4)*46,x:100+i*20,y:400}));
 const workers=new Map(projected.map((p,i)=>[p.key,{displayName:'Companion '+(i%8),character:{id:ids[i%8],name:'Companion'},status:{kind:statuses[i%4]},active:i===0}]));
 for(const labelMode of ['minimal','full'])results.push(bench('dense-labels-'+labelMode,n,()=>layoutStageLabels(projected,workers,{stageWidth:437,stageHeight:480,labelMode,hudBounds:Object.values(computeWorldHudBounds(437,480))}),{iterations:250,batch:1}));
 const motion=new WorldMotion2D({rng:()=>.5});const motionWorkers=projected.map((p,i)=>({key:p.key,status:statuses[i%4],animation:statuses[i%4]==='working'?'work':'idle',walk:{frameDurationMs:125}}));
 motion.sync({space:'bench',workers:motionWorkers,visible:true,workplaces:true,now:1000});assert.equal(motion.actors.size,n);
 results.push(bench('motion-sync-existing',n,()=>motion.sync({space:'bench',workers:motionWorkers,visible:true,workplaces:true,now:1000}),{iterations:300,batch:2}));
 let tickNow=1000;
 results.push(bench('motion-tick-16ms',n,()=>motion.tick(16,tickNow+=16),{iterations:300,batch:2}));
 results.push(bench('aura-all-working',n,i=>projected.map((p,j)=>computeWorkingAuraLayout(p,{charId:ids[j%8],statusKind:'working',now:1000+i*16})),{iterations:300,batch:2}));
}
for(const zoom of [.25,.5,1]){
 const cam=computeCameraTransform({viewWidth:437,viewHeight:480,mapWidth:1536,mapHeight:1568,zoom,focusX:768,focusY:784});
 const verifiedAssets=new Set(['sky','ocean','horizon','horizon-left','horizon-right','panorama']);
 const layout=computeBackgroundLayout(cam,{verifiedAssets});
 const b=bench('background-layout-camera-'+zoom,0,()=>computeBackgroundLayout(cam,{verifiedAssets}),{iterations:500,batch:10});
 b.drawPlan={pieces:layout.pieces.length,fills:layout.fills.length,seamBlends:layout.seamBlends.length,panorama:computeIslandPanoramaPlacement(cam,{verifiedAssets})};results.push(b);
}
const path=process.argv[2]??'scratch/phase24/controllers.json';mkdirSync(dirname(path),{recursive:true});
writeFileSync(path,JSON.stringify({evidence:'Pure unchanged controller functions, synthetic deterministic fixtures, Node V8. Not native FPS/frame/GPU timing.',node:process.version,counts:[1,8,16,32],fixture:'Index-based fixtures; motion rng constant 0.5',nativeRandomness:'Not controlled by this microbenchmark; native repeated trials measure the original stochastic runtime separately.',results,sink},null,2)+'\n');
console.log(JSON.stringify(results.map(({name,agents,medianMs,p95Ms})=>({name,agents,medianMs,p95Ms})),null,2));
