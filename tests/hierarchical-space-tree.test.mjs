import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

function element() {
  const attrs = {}, children = [];
  const node = new Proxy({ attrs, items: children }, { get(target, k) {
    if (k in target) return target[k];
    return (...args) => {
      if (k === 'child') children.push(args[0]);
      else if (k === 'children') children.push(...args[0]);
      else if (k === 'when') { if (args[0]) args[1](node); }
      else attrs[k + (k.startsWith('on_mouse_') ? ':' + args[0] : '')] = args.at(-1);
      return node;
    };
  } });
  return node;
}
globalThis.makeTreeTestElement = element;
const e = 'globalThis.makeTreeTestElement';
const imports = {
  'gpui-kit': 'export class View {}; export const div=' + e + ', svg=div, image=path=>div().asset(path);',
  'gpui-base': 'export const h_flex=' + e + ', v_flex=h_flex, ScrollHandle={};',
  'herdr': 'export const machines=()=>[],spaces=()=>[],shared=()=>null;export const ' +
    'agents terminals panes run openOverlay closeOverlay props exec hc theme setShared watchFolder window layout checking nextCommand'.split(' ')
      .map(n => n + '=()=>{throw Error("' + n + '")}').join(',') + ';',
};
const hook = registerHooks({ resolve(id, ctx, next) {
  return Object.hasOwn(imports, id) ? { url: 'data:text/javascript,' + encodeURIComponent(imports[id]), shortCircuit: true } : next(id, ctx);
} });
let Spaces;
try { ({ default: Spaces } = await import('../mods/pixel-mine-spaces/main.js')); } finally { hook.deregister(); }
function nodes(el) { return [el, ...(el?.items ?? []).flatMap(nodes)]; }
function rig() {
  const v = new Spaces();
  Object.assign(v,{ expandedSpaces:new Set(), rowIndexes:new Map(), rowFocus:new Map(), pressed:null, over:null,
    machines:[], reconnecting:{}, shown:new Set(['a','b']), agentRegistry:new Map() });
  const rows = ['a','b'].map((id,i) => {
    const spaceKey = JSON.stringify([null,id]);
    v.agentRegistry.set(spaceKey,{spaceKey, counts:{blocked:1},rows:[{agentKey:id, characterName:'Miner',status:'blocked',provider:'Codex'}]});
    return { w:{id,machine:null,name:id,named:true,active:i===0},i };
  });
  v.ordered = () => rows;
  v.spaceIconBadge = () => element().id('material');
  const render = () => v.grouped({},false,rows.map(r=>r.w),[]);
  return {v,rows,render};
}
test('tree disclosure, keyboard and Space events have independent targets', () => {
  const {v,rows,render} = rig();
  assert.equal(render().length,2);
  const disclosure = nodes(render()[0]).find(el=>el?.attrs?.role==='button');
  let stopped=0;
  const cx={stop_propagation(){stopped++;},notify(){}};
  for(const key of ['on_mouse_down:left','on_mouse_up:left','on_mouse_down:right','on_click']) disclosure.attrs[key]({},cx);
  assert.equal(stopped,4);
  assert.equal(v.pressed,null);
  v.keyboardRow({keystroke:'right'},cx,'b',v.agentRegistry.get('[null,"b"]'));
  assert.equal(render().length,4);
  rows.reverse();rows[0].w.name='Renamed';rows[0].w.active=true;
  v.agentRegistry.get('[null,"b"]').rows[0].status='working';
  assert.deepEqual(render().map(el=>el.attrs.id),['space-b','member-b','space-a','member-a']);
  const other=v.agentRegistry.get('[null,"a"]');
  other.rows=[];other.counts={};other.availability='unavailable';
  assert.equal(render().length,3);
  v.keyboardRow({keystroke:'left'},cx,'b',v.agentRegistry.get('[null,"b"]'));
  assert.deepEqual([...v.expandedSpaces],['[null,"a"]']);
  assert.equal(render().length,2);
});
test('summary uses only nonzero registered states and children omit unavailable metadata', () => {
  const {v,render}=rig();
  const parent=nodes(render()[0]);
  assert.ok(parent.some(el=>el?.attrs?.accessibility_label==='1 blocked'));
  assert.ok(!parent.some(el=>el?.attrs?.accessibility_label==='0 idle'));
  const group=v.agentRegistry.get('[null,"a"]');
  v.expandedSpaces.add(group.spaceKey);
  let child=render()[1];
  assert.equal(child.attrs.tooltip,'Miner · Blocked · Codex');
  assert.equal(child.items[2].items.length,2);
  delete group.rows[0].provider;
  child=render()[1];
  assert.equal(child.attrs.tooltip,'Miner · Blocked');
  assert.equal(child.items[2].items[1].items[0],'');
  assert.equal(child.attrs.on_click,undefined);
  assert.equal(child.attrs.id,'member-a');
});
test('all eight assigned portraits clip idle cell zero in the fixed two-line row', () => {
  const {v}=rig();
  for (const id of ['thunder','golden','amber','lavender','sakura','nao-star','luna-moon','prism-hanfu']) {
    const el=v.agentRow({agentKey:'one',characterName:'Custom',characterId:id,status:'blocked',terminalId:'t1'},{});
    const avatar=el.items[1];
    assert.equal(avatar.attrs.size,26);
    assert.equal(el.attrs.h,32);
    assert.deepEqual([avatar.items[0].attrs.left,avatar.items[0].attrs.top,avatar.items[0].attrs.w,avatar.items[0].attrs.h],[0,0,104,156]);
    assert.equal(avatar.items[0].attrs.asset,'mods/pixel-mine/sprites/chibi/'+id+'/atlas.png');
    assert.ok(el.attrs.tooltip.includes('t1'));
  }
  const row={agentKey:'a',characterName:'Miner',status:'idle',terminalId:'t2'};
  assert.deepEqual(v.agentRow(row,{}).items[1].items,['M']);
  assert.deepEqual(v.agentRow({...row,characterId:'../other'},{}).items[1].items,['M']);
});
test('duplicate custom names keep ordinal by agent key regardless of source order and status', () => {
  const {v}=rig();
  const row = {characterName:'Nimbus',status:'idle',provider:'Codex',model:'fixture',terminalId:'t2'};
  const a={...row,agentKey:'a',terminalId:'t1'}, b={...row,agentKey:'b'}, c={...row,agentKey:'c',characterName:'Other'};
  const names=rows=>v.agentRows(rows,{}).map(el=>el.items[2].items[0].items[0].items[0]);
  assert.deepEqual(names([b,a,c]),['Nimbus #2','Nimbus #1','Other']);
  assert.deepEqual(names([a,c,{...b,status:'working'}]),['Nimbus #1','Other','Nimbus #2']);
  assert.equal(a.characterName,'Nimbus');
});
test('two-line metadata joins only supplied segments and keeps full text in the tooltip', () => {
  const {v}=rig();
  const row={agentKey:'stable',characterName:'Long custom character name',terminalId:'machine/t3',status:'idle'};
  for (let mask=0;mask<8;mask++) {
    const values=['provider','model','effort'].filter((_,index)=>mask & (1<<index));
    const fields=Object.fromEntries(values.map(k=>[k,'long-'+k]));
    const el=v.agentRow({...row,...fields},{});
    assert.equal(el.items[2].items[1].items[0],Object.values(fields).join(' · '));
    assert.equal(el.attrs.tooltip,[row.characterName,'Idle',...Object.values(fields),row.terminalId].join(' · '));
  }
});
