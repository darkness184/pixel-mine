"""Disposable native API probes, not Card virtualization or performance data."""
import json,time
from pathlib import Path
from native_baseline import NativeRun,verify_package
from win32_driver import post_click,post_key

PROBE="""import {View,div,uniform_list,list} from 'gpui-kit';
import {v_flex,ScrollHandle,VirtualListScrollHandle,v_virtual_list} from 'gpui-base';
import {props,appHome,writeTextFile,closeOverlay} from 'herdr';
class Row extends View{
 init(p,cx){this.id=p.id;this.focus=cx.focus_handle();}
 render(){const id=this.id;return v_flex().h(44).child(div().id('left-'+id).track_focus(this.focus).child('A '+id).on_click(()=>{this.focus.focus();globalThis.__b1List.clicks.push('A'+id);}).on_key_down((e,cx)=>{if(e.keystroke==='enter'){globalThis.__b1List.clicks.push('Enter'+id);cx.stop_propagation();}})).child(div().id('right-'+id).child('B '+id).on_click(()=>globalThis.__b1List.clicks.push('B'+id)));}
}
export default class Probe extends View{
 init(_,cx){this.handle=ScrollHandle.new();this.virtual=VirtualListScrollHandle.new();this.mode='plain';this.clicks=[];this.ranges=[];this.handlerRefusal=null;this.stateRefusal=null;globalThis.__b1List=this;this.rows=this.mode==='retained'?Array.from({length:100},(_,i)=>cx.new(Row,{id:i})):[];}
 close(){this.handle.release();this.virtual.release();}
 render(cx){
  if(this.mode==='plain')return v_flex().h(300).w(400).overflow_y_scroll().track_scroll(this.handle).children(Array.from({length:100},(_,i)=>div().id('probe-'+i).h(30).flex_none().child('Disposable row '+i).on_click(()=>this.clicks.push('row'+i))));
  if(this.mode==='retained')return v_virtual_list('b1-retained',100,44,i=>'retained'+i,(range)=>{this.ranges.push(range);if(this.ranges.length>32)this.ranges.shift();return this.rows.slice(range.start,range.end);}).h(300).w(400).track_scroll(this.virtual);
  return v_virtual_list('b1-list',10000,30,i=>'row'+i,(range,cx2)=>{this.ranges.push(range);if(this.ranges.length>32)this.ranges.shift();
   return Array.from({length:range.end-range.start},(_,j)=>{const i=range.start+j;const row=div().h(30).child('Lazy native row '+i);
    try{row.on_click(()=>{});}catch(e){this.handlerRefusal=String(e);}
    try{cx2.focus_handle();}catch(e){this.stateRefusal=String(e);}
    return row;
   });
  }).h(300).w(400).track_scroll(this.virtual).on_item_click((key,cx2)=>{this.clicks.push(key);cx2.notify();});
 }}
"""
ACTION="""import {View,div} from 'gpui-kit';import {appHome,readTextFile,writeTextFile,closeOverlay,props} from 'herdr';
export default class Action extends View{init(_,cx){cx.spawn(async()=>{let out;try{const a=JSON.parse(await readTextFile(appHome()+'/list-input.json')),p=globalThis.__b1List;
 if(a.target!=null)(p.mode==='plain'?p.handle:p.virtual).scroll_to_item(a.target);
 const h=p.mode==='plain'?p.handle:p.virtual;
 out={mode:p.mode,offset:h.offset(),viewport:h.viewport_size(),content:h.content_size(),ranges:p.ranges,handlerRefusal:p.handlerRefusal,stateRefusal:p.stateRefusal,clicks:p.clicks};
 }catch(e){out={error:String(e)}}await writeTextFile(appHome()+'/list-output.json',JSON.stringify(out));closeOverlay(props().overlay);});}render(){return div();}}
"""

class ListRun(NativeRun):
 def launch_runtime(self):
  for mode in ['plain','lazy','retained']:
   p=self.s.home/'mods'/('list-b1-'+mode);p.mkdir();(p/'mod.json').write_text('{"place":"none","overlay":{"kind":"dialog","width":430,"height":340}}');(p/'main.js').write_text(PROBE.replace("this.mode='plain'","this.mode='"+mode+"'"),encoding='utf-8')
  p=self.s.home/'mods/list-action-b1';p.mkdir();(p/'mod.json').write_text('{"place":"none"}');(p/'main.js').write_text(ACTION,encoding='utf-8')
  super().launch_runtime()

def main():
 import sys
 verify_package();out=Path(sys.argv[1] if len(sys.argv)>1 else 'scratch/phase24b1/list-probe');n=ListRun(out,label='b1list')
 try:
  n.cli('do','mod.open','--name','list-b1-plain');time.sleep(2)
  def action(**args):
   p=n.s.home/'list-output.json'
   if p.exists():p.unlink()
   (n.s.home/'list-input.json').write_text(json.dumps(args));n.cli('do','mod.open','--name','list-action-b1')
   for _ in range(100):
    if p.exists():time.sleep(.2);return json.loads(p.read_text(encoding='utf-8'))
    time.sleep(.05)
   raise RuntimeError('List probe transport timeout')
  data={'initial':action(),'requestPlain80':action(target=80)};time.sleep(1);data['plain80']=action();n.cli('shot',out/'plain-scroll.png')
  n.cli('do','mod.open','--name','list-b1-plain');time.sleep(.3)
  n.cli('do','mod.open','--name','list-b1-lazy');time.sleep(2)
  data['lazyInitial']=action();data['requestLazy80']=action(target=80);time.sleep(1);data['lazy80']=action();n.cli('shot',out/'lazy-scroll.png')
  n.cli('do','mod.open','--name','list-b1-lazy');time.sleep(.3)
  n.cli('do','mod.open','--name','list-b1-retained');time.sleep(2)
  data['retainedInitial']=action();n.cli('shot',out/'retained.png')
  n.foreground();post_click(n.s.hwnd,620,285);time.sleep(.15);post_click(n.s.hwnd,620,323);time.sleep(.15);post_click(n.s.hwnd,620,285);post_key(n.s.hwnd,13);time.sleep(.3)
  data['retainedOsEvents']=action();data['retainedScrollRequest']=action(target=80);time.sleep(1);data['retained80']=action();n.cli('shot',out/'retained-80.png')
  (out/'results.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf-8');print(json.dumps(data,indent=2))
 finally:n.close()

if __name__=='__main__':main()
