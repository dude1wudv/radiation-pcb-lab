from pathlib import Path
import json
import xml.etree.ElementTree as ET
root = Path(__file__).resolve().parents[1] / 'reports'
sch = ET.parse(root / 'kicad.xml')
parts = {c.get('ref'):{f.get('name'):f.text or '' for f in c.findall('fields/field')} for c in sch.findall('components/comp')}
links = {p.get('ref')+'.'+p.get('pin'):dict(p.attrib,net=n.get('name')) for n in sch.findall('nets/net') for p in n.findall('node')}
assert len(parts)==15 and len(links)==84
(root/'bindings.json').write_text(json.dumps(dict(parts=parts,links=links),ensure_ascii=False,indent=2),encoding='utf-8')
