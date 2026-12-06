"""Bundle Task 24B.2.1 evidence after the isolated runs finish."""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument('evidence', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('--report', type=Path, default=Path('docs/phase-24/PLANNING-24B21.md'))
args = parser.parse_args()
files = {}
for path in sorted(args.evidence.rglob('*')):
    relative = path.relative_to(args.evidence)
    if not path.is_file() or 'extracted' in relative.parts:
        continue
    if relative.parts[0] == 'validation' or ('package' in relative.parts and len(relative.parts) > 2):
        continue
    if path.suffix not in {'.json', '.png', '.log', '.zip', '.txt'}:
        continue
    if path.name == 'host-console.log':
        continue
    data = path.read_bytes()
    if path.suffix in {'.json', '.log', '.txt'}:
        content = data.decode('utf-8-sig', errors='replace')
        for directory in (Path.cwd(), Path.home()):
            content = content.replace(str(directory), '<local>').replace(directory.as_posix(), '<local>')
            content = content.replace(json.dumps(str(directory))[1:-1], '<local>')
        data = content.encode()
    files[relative.as_posix()] = data

report = args.report
files[report.name] = report.read_bytes()
manifest = {name: hashlib.sha256(data).hexdigest().upper() for name, data in files.items()}
with zipfile.ZipFile(args.output, 'x', compression=zipfile.ZIP_DEFLATED) as archive:
    for name, data in files.items():
        archive.writestr(name, data)
    archive.writestr('SHA256.json', json.dumps(manifest, indent=2) + '\n')
with zipfile.ZipFile(args.output) as archive:
    assert all(hashlib.sha256(archive.read(name)).hexdigest().upper() == expected
               for name, expected in manifest.items())
print(f'Verified {len(manifest)} entries in {args.output}')
