import test from 'node:test';
import assert from 'node:assert/strict';
import * as cards from '../mods/pixel-mine/card-theme.js';
import * as camera from '../mods/pixel-mine/world-camera.js';
import * as world from '../mods/pixel-mine/world.js';
import { isExperimentalStageEnabled, WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { computeStageDimensions, layoutStageLabels } from '../mods/pixel-mine/world-ui-layout.js';
import { spacesPanelHeight, spacesExpandedSize } from '../mods/pixel-mine-spaces/presentation.js';

test('Spaces uses content height with bounded scrolling and preserves explicit expansion', () => {
  assert.equal(spacesPanelHeight(1),84);assert.equal(spacesPanelHeight(3),133);
  assert.equal(spacesPanelHeight(20),156);
  assert.deepEqual(spacesExpandedSize('240'), { px: 240 });
  assert.deepEqual(spacesExpandedSize('184'), { px: 184 });
  assert.deepEqual(spacesExpandedSize('weight:1.5'), { weight: 1.5 });
  assert.deepEqual(spacesExpandedSize(null), { weight: 100 });
  assert.deepEqual(spacesExpandedSize('999'), { weight: 100 });
  assert.deepEqual(spacesExpandedSize('weight:0'), { weight: 100 });
});

test('short World viewports use their measured height without clipping bottom controls', () => {
  const dims=computeStageDimensions({measuredBox:{width:377,height:137}});
  assert.equal(dims.height,137);
  const stage=new WorldStageController();stage.sync({space:'short',keys:['a'],width:377,height:137});
  assert.equal(stage.height,137);assert.equal(stage.cam.height,137);
});

test('theme never selects the World scene; explicit legacy preferences still work', () => {
  for (const sakuraTheme of [true, false]) {
    assert.equal(isExperimentalStageEnabled({ sakuraTheme }), true);
    assert.equal(isExperimentalStageEnabled({ sakuraTheme, readShared: () => true }), true);
    assert.equal(isExperimentalStageEnabled({ sakuraTheme, options: { experimentalStage: false } }), false);
  }
});

test('Cards/World preference survives theme changes and restart with legacy migration', () => {
  for (const view of ['cards', 'world']) {
    const store = new Map([[world.WORLD_VIEW_KEY, view]]);
    for (const theme of ['sakura','dark','light','nord']) {
      assert.equal(world.resolveWorldView({ readShared: k => store.get(k), readLocal: () => view === 'cards' ? 'world' : 'cards', theme }),view);
    }
  }
  assert.equal(world.resolveWorldView({ readShared: () => undefined, readLocal: () => 'world' }), 'world');
});

test('saved camera restores per-space center, zoom and mode without moving actors', () => {
  const a = new WorldStageController();
  a.sync({ space: 's1', keys: ['a'], width: 395, height: 400 });
  a.setZoom(.65); a.panBy(180,60);
  const saved=camera.cameraSnapshot(a,'s1');
  const b=new WorldStageController();b.sync({ space:'s1',keys:['a'],width:395,height:400 });
  const actor={...b.actors.get('a')};
  assert.equal(camera.restoreCameraSnapshot(b,saved,'s1'),true);
  assert.equal(b.zoom,.65);assert.ok(Math.abs(a.focusX-b.focusX)<.01);assert.ok(Math.abs(a.focusY-b.focusY)<.01);
  assert.deepEqual(b.actors.get('a'),actor);
  assert.equal(camera.restoreCameraSnapshot(b,saved,'s2'),false);
  assert.equal(camera.restoreCameraSnapshot(b,{...saved,centerX:Infinity},'s1'),false);
});

test('compact cards preserve sprite sizes, have 15–20 percent lower base geometry and grow with quota content', () => {
  for (const hero of [false,true]) {
    const m=cards.cardMetrics({hero});
    assert.equal(m.spriteSize,hero?96:80);
    assert.ok(m.stageHeight>=m.spriteSize);
    const ratio=m.baseHeight/m.previousBaseHeight;
    assert.ok(ratio>=.80 && ratio<=.85,JSON.stringify(m));
    assert.ok(cards.cardMetrics({hero,quotaHeight:48,model:true}).baseHeight>m.baseHeight);
  }
});

test('dense labels prioritize warnings, selected, hovered, working then idle and stay bounded', () => {
  const specs=[['idle','idle'],['work','working'],['hover','idle'],['selected','idle'],['warning','blocked'],['error','error']];
  const workers=new Map(specs.map(([key,kind])=>[key,{character:{name:'Very Long Character Name'},displayName:'A custom name that remains available',status:{kind,label:kind},active:key==='selected',hovered:key==='hover'}]));
  const poses=specs.map(([key])=>({key,visible:true,screenX:120,screenY:100}));
  const result=layoutStageLabels(poses,workers,{stageWidth:350,stageHeight:240});
  const priority=key=>result.get(key)?.priority;
  assert.ok(priority('warning')>priority('selected'));
  assert.ok(priority('selected')>priority('hover'));
  assert.ok(priority('hover')>priority('work'));
  assert.ok(priority('work')>priority('idle'));
  assert.ok(result.has('warning')&&result.has('error'));
  const boxes=[...result.values()];
  for (const b of boxes) {
    assert.ok(b.left>=4&&b.top>=4&&b.left+b.width<=346&&b.top+b.height<=236);
    assert.equal(b.overlapped,false);
  }
  const moved=layoutStageLabels(poses.map(p=>({...p,screenX:p.screenX+.2})),workers,{stageWidth:350,stageHeight:240,previousLabels:result});
  assert.deepEqual([...moved].map(([k,v])=>[k,v.left,v.top]),[...result].map(([k,v])=>[k,v.left,v.top]));
});

test('hover expansion keeps the original label under the pointer in a dense cluster', () => {
  const workers=new Map(Array.from({length:6},(_,i)=>['a'+i,{character:{name:'Thunder Kimono'},status:{kind:'idle',label:'Idle'}}]));
  const poses=[...workers.keys()].map(key=>({key,visible:true,screenX:175,screenY:150}));
  const before=layoutStageLabels(poses,workers,{stageWidth:350,stageHeight:240});
  const target=before.get('a1');workers.get('a1').hovered=true;
  const after=layoutStageLabels(poses,workers,{stageWidth:350,stageHeight:240,previousLabels:before}).get('a1');
  assert.equal(after.mode,'full');
  assert.ok(after.left<=target.left+target.width/2&&after.left+after.width>=target.left+target.width/2);
  assert.ok(after.top<=target.top+target.height/2&&after.top+after.height>=target.top+target.height/2);
});
