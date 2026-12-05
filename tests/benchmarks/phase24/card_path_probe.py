"""Cards scrolling attribution in a diagnostic disposable copy only."""
import json,time
from pathlib import Path
from dense_world import DenseRun
from native_baseline import verify_package
from win32_driver import post_wheel

class CardPathRun(DenseRun):
 def launch_runtime(self):
  p=self.s.home/'mods/pixel-mine/main.js';s=p.read_text(encoding='utf-8');anchor='    this.part = part;';assert anchor in s
  s=s.replace(anchor,anchor+"\n    if(part==='mine')globalThis.__b1CardScroll=ScrollHandle.new();",1);p.write_text(s,encoding='utf-8')
  p=self.s.home/'mods/pixel-mine/card-view.js';p.write_text(p.read_text(encoding='utf-8')+"\n{const original=premiumCardGrid;premiumCardGrid=(...a)=>original(...a).track_scroll(globalThis.__b1CardScroll);}\n",encoding='utf-8')
  super().launch_runtime()

def main():
 import sys
 verify_package();out=Path(sys.argv[1] if len(sys.argv)>1 else 'scratch/phase24b1/card-scroll');n=CardPathRun(out,'trace','b1cards')
 try:
  n.action(view='cards');n.grow(32);time.sleep(4)
  first=n.action();n.cli('shot',out/'cards-top.png');time.sleep(3);before=n.action()
  post_wheel(n.s.hwnd,350,650,notches=-80);time.sleep(2);middle=n.action();n.cli('shot',out/'cards-scrolled.png');time.sleep(3);after=n.action()
  def counts(a,b):return {k:b['dense']['calls'].get(k,{}).get('entered',0)-a['dense']['calls'].get(k,{}).get('entered',0) for k in ['Mine.render','premiumCardGrid','premiumCard','minerPortrait']}
  data={'evidence':'Disposable diagnostic ScrollHandle + function tracing, targeted Win32 wheel messages; no physical wheel acceptance','count':32,'beforeScroll':counts(first,before),'afterScroll':counts(middle,after),'topGeometry':before['cardScroll'],'scrolledGeometry':after['cardScroll'],'snapshots':[first,before,middle,after]}
  (out/'results.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf-8');print(json.dumps({k:v for k,v in data.items() if k!='snapshots'},indent=2))
 finally:n.close()

if __name__=='__main__':main()
