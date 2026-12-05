"""Fresh-output preservation gates; never overwrite approved 24A logs."""
import argparse,subprocess,sys,json
from pathlib import Path
import validate_baseline
from metrics import reserve_output

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--output',type=Path,required=True);a=ap.parse_args()
 reserve_output(a.output);validate_baseline.OUT=a.output.resolve();validate_baseline.main()
 p=subprocess.run([sys.executable,'-m','unittest','discover','-s','tests/benchmarks/phase24','-p','test_*.py','-v'],capture_output=True,encoding='utf-8')
 (a.output/'all-benchmark-tests.log').write_text(p.stdout+p.stderr,encoding='utf-8');assert p.returncode==0,p.stdout+p.stderr
 # Verify approved measurement records byte-for-byte, including their manifest.
 changed=subprocess.check_output(['git','diff','--name-only','99c4a0b','--','docs/phase-24/evidence'],text=True);assert not changed.strip(),changed
 evidence=Path('docs/phase-24/evidence');import hashlib
 manifest=json.loads((evidence/'manifest.json').read_text(encoding='utf-8'))
 for f in manifest['files']:assert hashlib.sha256((evidence.parent/f['path']).read_bytes()).hexdigest().upper()==f['sha256']
 result={'benchmarkSuiteReturncode':p.returncode,'approved24AEvidenceUnchanged':True,'fullReleaseGates':'validation.json in same directory'}
 (a.output/'dense-validation.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps(result))

if __name__=='__main__':main()
