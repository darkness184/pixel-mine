import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {layoutStageLabels as original} from './reference/world-ui-layout-rc5.mjs';
import {layoutStageLabels as production} from '../mods/pixel-mine/world-ui-layout.js';
import {avoidWorldHud as originalHud} from './reference/world-ui-layout-rc5.mjs';
import {avoidWorldHud as productionHud} from '../mods/pixel-mine/world-ui-layout.js';
import {fixtureSet} from './fixtures/phase24b2/fixtures.mjs';
const candidate=process.env.PIXEL_MINE_LABEL_CANDIDATE?(await import(pathToFileURL(resolve(process.env.PIXEL_MINE_LABEL_CANDIDATE)))).layoutStageLabels:production;
const candidateHud=process.env.PIXEL_MINE_LABEL_CANDIDATE?(await import(pathToFileURL(resolve(process.env.PIXEL_MINE_LABEL_CANDIDATE)))).avoidWorldHud:productionHud;

test('24B.2 reference is the frozen approved RC.5 module',()=>{
 const meta=JSON.parse(readFileSync(new URL('./fixtures/phase24b2/native-label-inputs.json',import.meta.url)));
 assert.equal(createHash('sha256').update(readFileSync(new URL('./reference/world-ui-layout-rc5.mjs',import.meta.url))).digest('hex').toUpperCase(),meta.referenceSha256);
});
test('24B.2 equivalent ordered Map outputs for captured, seeded, boundary and stress scenes',()=>{
 for(const f of fixtureSet()){
  const before=structuredClone(f),expected=original(f.projected,f.workers,f.options);
  assert.deepEqual([...candidate(f.projected,f.workers,f.options)],[...expected],f.name);
  assert.deepEqual(f,before,'inputs remain read-only: '+f.name);
  const moved=f.projected.map((p,i)=>({...p,screenX:p.screenX+(i%3)*.27,screenY:p.screenY+.13}));
  const workers=new Map([...f.workers].map(([k,w],i)=>[k,{...w,hovered:i%11===0}]));
  const opts={...f.options,previousLabels:expected};
  assert.deepEqual([...candidate(moved,workers,opts)],[...original(moved,workers,opts)],'previous-label/hover transition '+f.name);
 }
});

test('24B.2 malformed HUD cannot hide valid overlapping rectangles from the sweep',()=>{
 const projected=[{key:'a',visible:true,screenX:100,screenY:100}];
 const workers=new Map([['a',{displayName:'A',status:{kind:'idle'}}]]);
 const options={stageWidth:220,stageHeight:200,hudBounds:[{x:118,y:33,w:69,h:38},{x:NaN,y:0,w:10,h:10},{x:53,y:62,w:110,h:108},{x:51,y:21,w:106,h:22}]};
 assert.deepEqual([...candidate(projected,workers,options)],[...original(projected,workers,options)]);
});

test('24B.2 HUD escape preserves ties, extra fields, fractional bounds and identity',()=>{
 const sparse=Array(2);sparse[1]={x:30,y:30,w:70,h:60};
 const clear={x:1,y:1,w:2,h:2};
 assert.deepEqual(candidateHud(clear,sparse,220,200),originalHud(clear,sparse,220,200));
 let state=242002;const rng=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<500;i++){
  const width=40+rng()*640,height=35+rng()*400;
  const rect={x:rng()*width,y:rng()*height,w:5+rng()*100,h:5+rng()*40,extra:'preserved'};
  const bounds=Array.from({length:i%6},()=>({x:rng()*width,y:rng()*height,w:rng()*90,h:rng()*60}));
  if(i%13===0)bounds.splice(1,0,{x:NaN,y:1,w:12,h:12});
  const expected=originalHud(rect,bounds,width,height),actual=candidateHud(rect,bounds,width,height);
  assert.deepEqual(actual,expected,'HUD escape '+i);
  assert.equal(actual===rect,expected===rect,'unchanged rect identity '+i);
 }
});
