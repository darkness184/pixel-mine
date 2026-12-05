// Native-captured geometry replay; no production changes. Node V8 != native VM.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {layoutStageLabels} from '../../../mods/pixel-mine/world-ui-layout.js';
const input=JSON.parse(readFileSync(process.argv[2],'utf8')).after.dense.labelInput;
const output=process.argv[3];if(!output)throw Error('Supply fresh output directory');mkdirSync(output);
const options={...input.options,previousLabels:new Map(input.options.previousLabels)};
const workers=new Map(input.workers);
writeFileSync(output+'/captured-input.json',JSON.stringify(input,null,2)+'\n');
const calls=[];let result;
for(let i=0;i<5;i++){const t=performance.now();result=layoutStageLabels(input.projected,workers,options);calls.push(performance.now()-t);}
let source=readFileSync('mods/pixel-mine/world-ui-layout.js','utf8');
function insert(before,after){assert.ok(source.includes(before),before);source=source.replace(before,after);}
insert('function rectOverlapArea(a, b, pad = 2) {','function rectOverlapArea(a, b, pad = 2) { globalThis.__labelCounts.overlapTests++;');
insert('const tryPlace = (item, mode, w, h, avoidRects) => {','const tryPlace = (item, mode, w, h, avoidRects) => { globalThis.__labelCounts.placementAttempts++;');
insert('for (let x = minX; x <= endX; x += stepX) {','for (let x = minX; x <= endX; x += stepX) { globalThis.__labelCounts.radialCandidates++;');
insert('export function avoidWorldHud(rect, bounds, width, height) {','export function avoidWorldHud(rect, bounds, width, height) { globalThis.__labelCounts.hudAvoidCalls++;');
writeFileSync(output+'/counted-module.mjs',source);
globalThis.__labelCounts={overlapTests:0,placementAttempts:0,radialCandidates:0,hudAvoidCalls:0};
const counted=await import(pathToFileURL(resolve(output+'/counted-module.mjs')));
assert.deepEqual([...counted.layoutStageLabels(input.projected,workers,options)],[...result]);
const data={evidence:'Five individually timed unchanged-function Node V8 calls, captured native geometry. Separate counted clone is output-equivalent; not native timing or FPS.',actors:input.projected.length,viewport:[options.stageWidth,options.stageHeight],labelMode:options.labelMode,previousLabels:options.previousLabels.size,returnedLabels:result.size,individualCallsMs:calls,operationCounts:globalThis.__labelCounts};
writeFileSync(output+'/results.json',JSON.stringify(data,null,2)+'\n');console.log(JSON.stringify(data,null,2));
