import {readFileSync} from 'node:fs';
import {computeWorldHudBounds} from '../../reference/world-ui-layout-rc5.mjs';
export const captured=JSON.parse(readFileSync(new URL('./native-label-inputs.json',import.meta.url))).cases;
export function decode(input){return {projected:structuredClone(input.projected),workers:new Map(structuredClone(input.workers)),options:{...structuredClone(input.options),previousLabels:new Map(structuredClone(input.options.previousLabels??[]))}};}
export function synthetic(n,seed,pattern='cluster',mode='minimal',width=437,height=282,zoom=.5){
 let s=seed>>>0;const rng=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
 const projected=[],workers=new Map(),kinds=['working','idle','blocked','error','done'];
 for(let i=0;i<n;i++){
  const key='actor-'+String(i).padStart(3,'0');let x,y;
  if(pattern==='overlap'){x=width/2;y=height/2;}
  else if(pattern==='spread'){x=8+(i%8)*(width-16)/8;y=20+Math.floor(i/8)*Math.max(15,(height-40)/Math.ceil(n/8));}
  else if(pattern==='boundary'){x=[-30,0,width,width+30][i%4]+rng();y=[-3,0,height,height+35][i%4]+rng();}
  else{x=width*.5+(rng()-.5)*75;y=height*.55+(rng()-.5)*70;}
  projected.push({key,visible:i%19!==18,screenX:x,screenY:y,aboard:i%13===0,swimming:i%17===0});
  workers.set(key,{displayName:i%3?'Companion '+(i%8):'Very long custom nhân vật 🌸 '+(i%4),character:{name:'Companion'},status:{kind:kinds[i%5],label:kinds[i%5]},active:i===n-1,hovered:i===n-2});
 }
 return {projected,workers,options:{stageWidth:width,stageHeight:height,spriteSize:62*zoom,tileW:96,zoom,labelMode:mode,hudBounds:Object.values(computeWorldHudBounds(width,height)),occupiedRects:[{x:width*.35,y:height*.4,w:37.25,h:19.5}],previousLabels:new Map()}};
}
export function fixtureSet(){
 const cases=captured.map(c=>({name:c.source,...decode(c.input)}));
 for(const n of [1,8,16,20,24,28,32,64])for(const mode of ['minimal','hidden','full'])for(const pattern of ['cluster','spread','overlap','boundary']){
  const index=cases.length;cases.push({name:`${n}-${mode}-${pattern}`,...synthetic(n,242002+index,pattern,mode,[350.25,437,680][index%3],[96,180.5,282,400][index%4],[.25,.5,1,2.2][index%4])});
 }
 for(let seed=1;seed<=80;seed++)cases.push({name:'seed-'+seed,...synthetic([1,8,16,20,24,28,32,64][seed%8],seed,'cluster',['minimal','hidden','full'][seed%3],240+seed*5.13,90+seed*3.7,[.25,.5,1,2][seed%4])});
 for(const n of [32,64])for(const height of [1,24,48,87])for(const mode of ['minimal','hidden','full'])cases.push({name:`short-${n}-${height}-${mode}`,...synthetic(n,242002+height,'cluster',mode,350.25,height,.5)});
 return cases;
}
