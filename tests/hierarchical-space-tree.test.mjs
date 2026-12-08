import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { terminalDisplayLabels } from '../mods/pixel-mine-spaces/presentation.js';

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
const store = new Map();
let writes = 0;
let native;
globalThis.treeHost = {
  shared: key => store.get(key), setShared: (key, value) => { writes++; store.set(key, value); },
};
const imports = {
  'gpui-kit': 'export class View {}; export const div=' + e + ', svg=div, image=path=>div().asset(path);',
  'gpui-base': 'export const h_flex=' + e + ', v_flex=h_flex, ScrollHandle={};',
  'herdr': 'export const {shared,setShared}=globalThis.treeHost;export const ' +
    'spaces agents terminals panes machines notify run focused'.split(' ').map(n => n+'=(...args)=>globalThis.nativeTree.'+n+'(...args)').join(',') + ';export const ' +
    'openOverlay closeOverlay props exec hc theme watchFolder window layout checking nextCommand'.split(' ')
      .map(n => n + '=()=>{throw Error("' + n + '")}').join(',') + ';',
};
const hook = registerHooks({ resolve(id, ctx, next) {
  return Object.hasOwn(imports, id) ? { url: 'data:text/javascript,' + encodeURIComponent(imports[id]), shortCircuit: true } : next(id, ctx);
} });
let Spaces;
try { ({ default: Spaces } = await import('../mods/pixel-mine-spaces/main.js')); } finally { hook.deregister(); }
function nodes(el) { return [el, ...(el?.items ?? []).flatMap(nodes)]; }
function rig(reset = true) {
  if (reset) { store.clear(); writes = 0; }
  native = globalThis.nativeTree = { machines:()=>[],spaces:()=>[], notify:()=>{} };
  const v = new Spaces();
  Object.assign(v,{ visibleTreeHandles:new Set(), treeHandles:new Map(), rowIndexes:new Map(), rowFocus:new Map(), pressed:null, over:null,
    machines:[], reconnecting:{}, shown:new Set(['a','b']), agentRegistry:new Map() });
  const rows = ['a','b'].map((id,i) => {
    const spaceKey = JSON.stringify([null,id]);
    v.agentRegistry.set(spaceKey,{spaceKey, machine:null, availability:'ready', counts:{blocked:1},rows:[{agentKey:id, characterName:'Miner',status:'blocked',provider:'Codex'}]});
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
  assert.deepEqual([...store.values()].map(p=>p.expanded),[true,false]);
  assert.equal(render().length,2);
});
test('summary uses only nonzero registered states and children omit unavailable metadata', () => {
  const {v,render}=rig();
  const parent=nodes(render()[0]);
  assert.ok(parent.some(el=>el?.attrs?.accessibility_label==='1 blocked'));
  assert.ok(!parent.some(el=>el?.attrs?.accessibility_label==='0 idle'));
  const group=v.agentRegistry.get('[null,"a"]');
  v.changePreference(group.spaceKey,{expanded:true},{notify(){}});
  let child=render()[1];
  assert.equal(child.attrs.tooltip,'Miner · Blocked · Codex');
  assert.equal(child.items[2].items.length,2);
  delete group.rows[0].provider;
  child=render()[1];
  assert.equal(child.attrs.tooltip,'Miner · Blocked');
  assert.equal(child.items[2].items[1].items[0],'');
  assert.equal(typeof child.attrs.on_click,'function');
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
import { sortedAgentRows, treePreference, treePreferenceKey } from '../mods/pixel-mine-spaces/presentation.js';

test('preferences are independent for local and remote Spaces and survive replacement views', () => {
  const {v}=rig();
  const local=JSON.stringify([null,'same']), remote=JSON.stringify(['box','same']);
  const cx={notify(){}};
  assert.deepEqual(treePreference(null),{expanded:false,sort:'native',hierarchy:false});
  v.changePreference(local,{expanded:false},cx);
  assert.equal(writes,0);
  store.set('pixel-mine.space-materials','unchanged');
  v.changePreference(local,{expanded:true},cx);
  v.changePreference(remote,{sort:'attention'},cx);
  const next=rig(false);
  next.v.changePreference(local,{expanded:true},cx);
  assert.equal(writes,2);
  assert.deepEqual(store.get(treePreferenceKey(local)),{version:1,expanded:true,sort:'native',hierarchy:false});
  assert.deepEqual(store.get(treePreferenceKey(remote)),{version:1,expanded:false,sort:'attention',hierarchy:false});
  next.render();
  assert.equal(writes,2);
  assert.equal(store.get('pixel-mine.space-materials'),'unchanged');
  for(const raw of ['bad',[],{version:1,expanded:'yes',sort:'speed'},{version:2,expanded:true}])
    assert.deepEqual(treePreference(raw),{expanded:false,sort:'native',hierarchy:false});
  store.set(treePreferenceKey(local),{version:4,future:1});
  next.v.changePreference(local,{expanded:true},cx);
  assert.deepEqual(store.get(treePreferenceKey(local)),{version:4,future:1});
  assert.equal(writes,2);
});

test('attention ordering preserves native ties, leaves neutral states separate and never modifies registry rows', () => {
  const rows=['idle','unknown','working','done','blocked','error','blocked','idle'].map((status,nativeOrder)=>Object.freeze({status,nativeOrder}));
  Object.freeze(rows);
  assert.equal(sortedAgentRows(rows,'native'),rows);
  const result=sortedAgentRows(rows,'attention');
  assert.deepEqual(result.map(r=>r.nativeOrder),[5,4,6,2,0,7,1,3]);
  assert.deepEqual(result.slice(-2).map(r=>r.status),['unknown','done']);
  assert.deepEqual(rows.map(r=>r.nativeOrder),[0,1,2,3,4,5,6,7]);
});

test('click and Enter revalidate exact locators, reject retargeted gestures, missing and ambiguous panes', () => {
  const {v}=rig();
  const events=[],warnings=[];
  const pairs=['a','b'].map((space,i)=>({space,tab:'tab'+i,pane:'p'+i,address:'t'+i,status:'working',app:'codex'}));
  const spaces=pairs.map(a=>({id:a.space,machine:null,tabs:[{id:a.tab}]}));
  const panes=pairs.map(a=>({pane:a.pane,tab:a.tab,terminal:a.address}));
  Object.assign(native,{spaces:()=>spaces,agents:()=>pairs,panes:()=>panes,machines:()=>[{name:null,layout:'ready'}],
    terminals:()=>pairs.map(a=>({address:a.address,state:'live'})),run:(...args)=>events.push(args),notify:n=>warnings.push(n)});
  const group={machine:null,availability:'ready'};
  const rows=pairs.map(a=>({agentKey:JSON.stringify([null,a.address]),spaceKey:JSON.stringify([null,a.space]),
    characterName:'Nimbus',provider:'codex',status:a.status,paneId:a.pane,tabId:a.tab,terminalId:a.address}));
  const [a,b]=rows.map(row=>v.agentRow(row,{},undefined,group));
  const cx={stop_propagation(){}};
  a.attrs['on_mouse_down:left']({},cx);
  b.attrs.on_click({},cx);
  assert.equal(events.length,0);
  for(const el of [a,b]) {
    el.attrs['on_mouse_down:left']({},cx);el.attrs.on_click({},cx);
  }
  a.attrs.on_key_down({keystroke:'enter'},cx);
  assert.deepEqual(events,[['pane.focus',{pane:'p0'}],['pane.focus',{pane:'p1'}],['pane.focus',{pane:'p0'}]]);
  assert.equal(v.pendingNavigation.paneId,'p0');
  panes.push({...panes[0],tab:'remote-tab'});
  v.navigateAgent(rows[0]);assert.equal(events.length,3);
  panes.pop();
  native.run=()=>{throw Error('gone');};
  v.navigateAgent(rows[0]);assert.equal(v.pendingNavigation,null);
  pairs.pop();v.navigateAgent(rows[1]);
  assert.equal(warnings.length,3);
  assert.equal(writes,0);
  assert.equal(v.agentRow(rows[0],{},undefined,{machine:'box',availability:'ready'}).attrs.on_click,undefined);
});
test('sort click and keyboard update only one expanded Space without activating the parent', () => {
  const {v,render}=rig();
  const cx={notify(){},stop_propagation(){stops++;}};
  let stops=0;
  for(const group of v.agentRegistry.values())v.changePreference(group.spaceKey,{expanded:true},cx);
  const first='[null,"a"]', second='[null,"b"]';
  const button=()=>nodes(render()[0]).find(el=>el?.attrs?.id==='sort-'+first);
  let b=button();
  assert.equal(b.attrs.tooltip,'Sort: Native Order');
  for(const event of ['on_mouse_down:left','on_mouse_up:left','on_mouse_down:right','on_click'])b.attrs[event]({},cx);
  assert.equal(stops,4);
  assert.deepEqual(store.get(treePreferenceKey(first)),{version:1,expanded:true,sort:'attention',hierarchy:false});
  assert.deepEqual(store.get(treePreferenceKey(second)),{version:1,expanded:true,sort:'native',hierarchy:false});
  b=button();assert.equal(b.attrs.tooltip,'Sort: Attention First');
  b.attrs.on_key_down({keystroke:'space'},cx);
  assert.equal(store.get(treePreferenceKey(first)).sort,'native');
  assert.equal(v.pressed,null);
});
test('Hierarchy opt-in is per Space, survives remount and renders only cached visible rows', () => {
  const { v, render } = rig();
  const key = '[null,"a"]';
  const other = '[null,"b"]';
  const cx = { stop_propagation() {}, notify() {} };
  v.refreshHierarchy = () => {};
  v.hierarchy = new Map();
  globalThis.nativeTree.panes = () => [];
  v.changePreference(key, { expanded: true }, cx);
  v.changePreference(other, { expanded: true }, cx);
  const toggle = nodes(render()[0]).find(el => el?.attrs?.id === 'hierarchy-mode-' + key);
  toggle.attrs.on_click({}, cx);
  assert.equal(treePreference(store.get(treePreferenceKey(key))).hierarchy, true);
  assert.equal(treePreference(store.get(treePreferenceKey(other))).hierarchy, false);
  const next = rig(false);
  next.v.hierarchy = new Map([[key, [{ agentKey: 'root', terminalId: 't1', status: 'idle',
    branch: { depth: 0, childCount: 2, open: false, hidesSelection: true } }]]]);
  assert.deepEqual(next.render().map(el => el.attrs.id), ['space-a', 'member-root', 'space-b', 'member-b']);
  const root = next.render()[1];
  assert.match(root.attrs.tooltip, /Contains focused terminal/);
  assert.equal(root.attrs.on_click, undefined);
});
test('Hierarchy header counts include collapsed agents and replaces only the Classic Space badges', () => {
  const { v, render } = rig();
  const key = '[null,"a"]';
  store.set(treePreferenceKey(key), { version: 1, expanded: true, hierarchy: true });
  v.hierarchy = new Map([[key, []]]);
  v.hierarchyCounts = new Map([[key, { total: 5, paneLess: 3 }]]);
  const header = nodes(render()[0]);
  const count = header.find(el => el?.attrs?.tooltip?.startsWith('5 agents in hierarchy'));
  assert.equal(count.attrs.tooltip, '5 agents in hierarchy: 2 pane-bound, 3 pane-less. Includes collapsed branches.');
  assert.equal(header.some(el => el?.attrs?.id === key + 'blocked'), false);
  const enabled = header.find(el => el?.attrs?.id === 'hierarchy-mode-' + key);
  assert.equal(enabled.attrs.tooltip, 'Disable Hierarchy and return to Classic');
  store.set(treePreferenceKey(key), { version: 1, expanded: true, hierarchy: false });
  const classic = nodes(render()[0]);
  assert.equal(classic.some(el => el?.attrs?.id === key + 'blocked'), true);
  const disabled = classic.find(el => el?.attrs?.id === 'hierarchy-mode-' + key);
  assert.match(disabled.attrs.tooltip, /^Enable Hierarchy/);
});
test('Hierarchy subtitles retain native identity and metadata, and only exact focus fills the row', () => {
  const { v } = rig();
  const t = { selected: '#543456', accent: '#b37beb' };
  const group = { machine: null, availability: 'ready' };
  const agent = { agentKey: 'child', terminalId: 't7', nativeIdentity: 'build-worker',
    characterName: 'Miner', provider: 'Codex', model: 'gpt-5', effort: 'high',
    status: 'working', paneId: 'p7', incarnation: 'current' };
  const focused = v.agentRow({ ...agent, branch: { depth: 2, selected: true } }, t, null, group);
  assert.equal(focused.attrs.bg, t.selected);
  assert.equal(focused.attrs.pl, 32);
  assert.match(focused.attrs.tooltip, /build-worker · Codex · gpt-5 · high/u);
  const collapsed = v.agentRow({ ...agent, branch: { depth: 0, childCount: 1, hidesSelection: true } }, t, null, group);
  assert.equal(collapsed.attrs.bg, undefined);
  assert.match(nodes(collapsed).find(el => el?.attrs?.id === 'branch-child').attrs.tooltip, /contains focused terminal/);
});
test('terminal labels validate optional literal text and ignore unrelated keys', () => {
  const name = 'pixel-mine.v1.display-name';
  const role = 'pixel-mine.v1.role';
  assert.deepEqual(terminalDisplayLabels(), {});
  assert.deepEqual(terminalDisplayLabels({ [name]: '  Café 👩‍💻  ', [role]: '任意の役割', 'codex.model': 'model' }),
    { displayName: 'Café 👩‍💻', role: '任意の役割' });
  assert.deepEqual(terminalDisplayLabels({ [name]: '<b>literal</b>' }), { displayName: '<b>literal</b>' });
  assert.deepEqual(terminalDisplayLabels({ [name]: 'bad\u202e', [role]: ['admin'] }), {});
  assert.deepEqual(terminalDisplayLabels({ [name]: 'x\n', [role]: 'x'.repeat(49) }), {});
  assert.deepEqual(terminalDisplayLabels({ [name]: '😀'.repeat(96), [role]: ' ' }), { displayName: '😀'.repeat(96) });
  assert.deepEqual(terminalDisplayLabels({ [name]: '😀'.repeat(97), [role]: 'pairing' }), { role: 'pairing' });
  assert.deepEqual(terminalDisplayLabels({ 'pixel-mine.v2.role': 'ignored', [name]: 42 }), {});
});

test('optional aliases preserve character identity and role appears in the row tooltip', () => {
  const { v } = rig();
  const group = { machine: null, availability: 'ready' };
  const row = { agentKey: 'agent', terminalId: 't1', characterName: 'Miner', nativeIdentity: 'worker',
    displayName: 'Build helper', role: 'Pairing', provider: 'codex', status: 'idle', branch: {depth:0} };
  let result = v.agentRow(row, {}, null, group);
  assert.equal(result.attrs.tooltip, 'Miner · Idle · Build helper · worker · codex · Role: Pairing · Terminal binding unavailable · t1');
  result = v.agentRow({ ...row, characterName: undefined }, {}, null, group);
  assert.match(result.attrs.tooltip,/^Build helper · Idle · worker · codex/);
});
test('duplicate aliases stay distinct and retain their native terminal identities', () => {
  const { v } = rig();
  const group = { machine: null, availability: 'ready' };
  const rows = ['t2', 't1'].map(id => ({ agentKey: id, terminalId: id, displayName: 'Same alias',
    nativeIdentity: 'worker-' + id, status: 'idle', branch: {depth:0} }));
  const rendered = v.agentRows(rows, {}, group);
  assert.deepEqual(rendered.map(row => row.attrs.id), ['member-t2', 'member-t1']);
  assert.match(rendered[0].attrs.tooltip, /^Same alias #2 .*worker-t2/u);
  assert.match(rendered[1].attrs.tooltip, /^Same alias #1 .*worker-t1/u);
});
