"""Audit published design evidence, knowledge entries and local documentation links."""
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def check(condition, detail):
    if not condition:
        raise ValueError(detail)


def read(path):
    return (ROOT / path).read_text(encoding='utf-8')


def local_file(path):
    resolved = path.resolve()
    check(resolved.is_relative_to(ROOT) and resolved.is_file(), f'Invalid reference {path}')


entries = set()
for line in read('knowledge/memory.jsonl').splitlines():
    row = json.loads(line)
    key = row['id']
    check(key not in entries and key, f'Duplicate or empty ID {key}')
    entries.add(key)
    date.fromisoformat(row['date'])
    check(row['status'] in {'verified', 'decision', 'estimate', 'pending'}, key)
    for name in ['project', 'device', 'revision', 'question', 'answer', 'scope']:
        check(isinstance(row[name], str) and row[name].strip(), f'{key} {name}')
    for name in ['tags', 'sources']:
        check(isinstance(row[name], list) and row[name] and all(isinstance(s, str) and s for s in row[name]), key)
    for source in row['sources']:
        local_file(ROOT / source)
    check(key in read('knowledge/README.md'), f'Missing index entry {key}')
check(entries, 'Empty knowledge base')
for folder in ['.', 'journal', 'knowledge', 'AT89S52-Min', 'AT89S52-Layout']:
    for md in (ROOT / folder).glob('*.md'):
        for href in re.findall(r'\]\(([^)]+)\)', md.read_text(encoding='utf-8')):
            if not href.startswith(('https://', 'http://', '#')):
                local_file(md.parent / href.split('#')[0])

board = ROOT / 'AT89S52-Layout/reports'
drc = json.loads(read(board / 'drc.json'))
for group in ['violations', 'schematic_parity', 'unconnected_items']:
    check(drc[group] == [], group)
erc = json.loads(read(board / 'erc.json'))
check(erc['sheets'] and all(not s['violations'] for s in erc['sheets']), 'Board ERC')
layout = json.loads(read(board / 'layout.json'))
parts = {p['id']: p for p in layout['placed']}
check(len(parts) == 15 and parts['U1']['x'] == parts['U1']['y'] == 0, 'Placement')
check(all(p['clearance'] >= layout['R'] for k,p in parts.items() if k != 'U1'), 'Clearance')
base = ROOT / 'AT89S52-Min'
with TemporaryDirectory() as tmp:
    for name in ['openpe-erc.json', 'kicad-erc.json', 'openpe.xml']:
        shutil.copy(base / 'reports' / name, tmp)
    shutil.copy(base / 'reports/kicad-public.xml', Path(tmp) / 'kicad.xml')
    subprocess.run([sys.executable, base / 'automation/run.py', '--audit', tmp], check=True)
    check(json.loads(read(Path(tmp) / 'checks.json')) == json.loads(read(base / 'reports/checks.json')), 'Wiring evidence')
print(f'PASS | {len(entries)} knowledge entries, sources, local links, ERC/DRC snapshots, placement')
