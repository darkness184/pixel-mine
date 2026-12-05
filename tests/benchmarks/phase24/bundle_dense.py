"""Create the requested owner-review bundle, never a runtime installer."""
import gzip,hashlib,json,zipfile
from pathlib import Path

R=Path(__file__).resolve().parents[3];S=R/'scratch/phase24b1';D=R/'docs/phase-24/evidence-24b1'

def main():
 files={}
 paths=[R/'docs/phase-24'/n for n in ['DENSE-WORLD-24B1.md','CARD-VIRTUALIZATION-24B1.md','HANDOFF.md']]
 paths += [R/n for n in ['LICENSE','ASSET_LICENSES.md','THIRD_PARTY_NOTICES.md','LICENSES/ARTWORK-LICENSE.txt']]
 paths+=list(D.rglob('*'))+[p for p in (R/'tests/benchmarks/phase24').iterdir() if p.is_file() and p.suffix in ['.py','.mjs','.md']]+[R/'tests/e2e/windows/win32_driver.py']
 for p in paths:
  if p.is_file():files[p.relative_to(R).as_posix()]=p.read_bytes()
 raw=json.loads(gzip.decompress((D/'raw-results.json.gz').read_bytes()))
 for name,data in raw.items():
  files['measurements/'+name]=(json.dumps(data,indent=2,ensure_ascii=False)+'\n').encode('utf-8')
  case=(S/name).parent
  for capture in ['capture.png','capture-start.png','capture-warm.png','copy-details.png']:
   p=case/capture
   if p.exists():files['native-captures/'+case.relative_to(S).as_posix()+'/'+capture]=p.read_bytes()
 for case in ['card-scroll-v2','list-probe-final']:
  for p in (S/case).glob('*.png'):files['native-captures/'+case+'/'+p.name]=p.read_bytes()
 files['OWNER-REVIEW.txt']=(
  'Task 24B.1 review evidence. NOT a runtime installer.\n'
  'Start with docs/phase-24/DENSE-WORLD-24B1.md and CARD-VIRTUALIZATION-24B1.md.\n'
  'Controls are unchanged official RC.5. Cached labels and omitted visuals are diagnostic only.\n'
  'Native pointer/key evidence uses posted Win32 events, not physical devices.\n'
  'Reproduce scripts from the matching repository checkout with its verified official RC.5 ZIP.\n'
  'All measurement JSON is sanitized; native console logs and failed startup paths are not bundled.\n'
  'Prior 24A evidence and published RC.5 remain unchanged. No optimization is implemented.\n'
 ).encode()
 manifest={'purpose':'owner review, not installation','entries':[{'path':n,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest().upper()} for n,data in sorted(files.items())]}
 files['bundle-manifest.json']=(json.dumps(manifest,indent=2)+'\n').encode()
 target=S/'Task-24B1-owner-review.zip'
 with zipfile.ZipFile(target,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
  for name,data in sorted(files.items()):
   info=zipfile.ZipInfo(name,(2026,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;info.external_attr=0o100644<<16;info.create_system=3;z.writestr(info,data)
 with zipfile.ZipFile(target) as z:
  for item in manifest['entries']:assert hashlib.sha256(z.read(item['path'])).hexdigest().upper()==item['sha256']
 result={'path':target.relative_to(R).as_posix(),'files':len(files),'bytes':target.stat().st_size,'sha256':hashlib.sha256(target.read_bytes()).hexdigest().upper(),'verifiedEntries':len(manifest['entries'])}
 (S/'review-bundle.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps(result,indent=2))

if __name__=='__main__':main()
