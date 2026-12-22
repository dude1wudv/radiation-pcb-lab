"""Build and check the Rev A bench schematic in a fresh output directory."""
from pathlib import Path
import json, os, sys, subprocess, argparse, shutil
from xml.etree import ElementTree as ET
from datetime import datetime

HERE = Path(__file__).resolve().parent
NAME = 'AT89S52-Min'
DEFAULT_KICAD = Path(os.getenv('LOCALAPPDATA', '')) / 'Programs/KiCad/10.0'
# The checked wiring plan is independent of symbol coordinates and net naming.
PLAN = {
    '+5V': 'J1.1 J2.1 C1.1 C2.1 C5.1 RN1.1 SW1.1 U1.38 U1.29',
    'GND': 'J1.2 J2.6 J3.3 C1.2 C2.2 C3.2 C4.2 R1.2 D1.2 U1.16 U1.17',
    'XTAL1': 'U1.15 Y1.1 C3.1', 'XTAL2': 'U1.14 Y1.2 C4.1',
    'RST': 'U1.4 R1.1 R2.2 D1.1 C5.2 J2.5', 'SW': 'SW1.2 R2.1',
    'MOSI': 'J2.2 U1.1', 'MISO': 'J2.3 U1.2', 'SCK': 'J2.4 U1.3',
    'TXD': 'U1.7 J3.1', 'RXD': 'U1.5 J3.2',
    **{f'P0.{i}': f'U1.{37-i} RN1.{i+2}' for i in range(8)},
}
UNUSED = {f'U1.{i}' for i in [6,28,39,*range(8,14),*range(18,28),*range(40,45)]}


def require(ok, why):
    if not ok:
        raise ValueError(why)


def read_xml(doc, kind):
    specs = {}
    for c in doc.findall('./components/comp'):
        ref = c.attrib['ref']
        require(ref not in specs, f'duplicate component {ref}')
        specs[ref] = (c.findtext('value'), c.findtext('footprint'))
    require(len(specs)==15 and all(v and f for v,f in specs.values()), 'BOM or footprint missing')
    require(specs['U1']==('AT89S52-24AU','Package_QFP:TQFP-44_10x10mm_P0.8mm'), 'U1 variant')
    libs = {s.get('part'):{p.get('num'):p.get('name') for p in s.findall('./pins/pin')} for s in doc.findall('./libparts/libpart')}
    require(libs['D_Schottky']=={'1':'K','2':'A'}, 'D1 pin convention changed')
    u = libs['AT89S52-24AU']
    require(set(u)=={str(i) for i in range(1,45)}, '44A numbering')
    for i,n in enumerate(json.loads((HERE/'44A.json').read_text('utf8')),1):
        expected=n.replace('ALE / /PROG','ALE/~{PROG}').replace(' ','')
        require(u[str(i)]==expected,f'{kind} pin {i}: {u[str(i)]} vs {expected}')
    nets, singleton, seen = {}, set(), set()
    for n in doc.findall('./nets/net'):
        endpoints=[]
        for node in n.findall('node'):
            p = node.attrib['ref']+'.'+node.attrib['pin']
            require(p not in seen, f'duplicate endpoint {p}')
            seen.add(p)
            endpoints.append(p)
        require(endpoints,'empty net')
        if len(endpoints)==1:
            require(kind=='kicad' and n.get('name','').startswith('unconnected-') and 'no_connect' in n[0].get('pintype',''),f'unexpected singleton {endpoints}')
            singleton.update(endpoints)
        else:
            nets[frozenset(endpoints)]=n.attrib['name']
    require(singleton==(UNUSED if kind=='kicad' else set()),f'{kind} NC mismatch {singleton ^ UNUSED}')
    require(len(nets)==len(PLAN),f'{kind} net count {len(nets)}')
    names={}
    for key,row in PLAN.items():
        group=frozenset(row.split())
        require(group in nets,f'{kind} wrong wiring for {key}, expected {row}')
        netname=nets[group]
        if key!='SW' and not key.startswith('P0.'):
            require(netname.lstrip('/')==key,f'{key} signal label changed to {netname}')
        names[key]=netname
    return specs,names


def audit(reports):
    op=json.loads((reports/'openpe-erc.json').read_text('utf8'))
    ki=json.loads((reports/'kicad-erc.json').read_text('utf8'))
    require(op['complete'] and not op['truncated'] and not op['issues'],'OpenPE ERC')
    require(ki['sheets'] and all(not s['violations'] for s in ki['sheets']),'KiCad ERC')
    a,na=read_xml(ET.parse(reports/'openpe.xml'),'openpe')
    b,nb=read_xml(ET.parse(reports/'kicad.xml'),'kicad')
    require(a==b,'different component values or footprints')
    summary=dict(kicad=ki['kicad_version'],openpe_rules=len(op['checkedRules']),openpe_issues=0,kicad_issues=0,
        kicad_default_ignored=[r['key'] for r in ki['ignored_checks']],parts=len(a),connected_nets=len(PLAN),
        connected_endpoints=sum(len(s.split()) for s in PLAN.values()),
        intentionally_open=sorted(UNUSED),physical_nc=[6,28,39],
        net_names={k:[na[k],nb[k]] for k in PLAN if na[k]!=nb[k]},
        checked_wiring=PLAN)
    (reports/'checks.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8')
    print('PASS | 44 MCU pins, 15 parts, 19 nets, 60 connected endpoints, 24 known unused pins')


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--openpe',type=Path,default=HERE.parents[1]/'OpenPE')
    cli.add_argument('--kicad',type=Path,default=DEFAULT_KICAD)
    cli.add_argument('--out',type=Path,default=HERE.parent/'runs'/datetime.now().strftime('%Y%m%d-%H%M%S'))
    cli.add_argument('--audit',type=Path,help='Check an existing reports directory without regenerating')
    args=cli.parse_args()
    if args.audit:
        audit(args.audit)
        return
    root=args.out.resolve()
    root.mkdir(parents=True,exist_ok=False)
    ki=args.kicad.resolve()
    subprocess.run(['node','--import','tsx',HERE/'generate.mjs',root,ki/'share/kicad'],cwd=args.openpe,check=True)
    reports=root/'reports'
    sch=root/'design'/(NAME+'.kicad_sch')
    def run(*args):
        subprocess.run([ki/'bin/kicad-cli.exe','sch',*args,sch],cwd=root,check=True)
    run('erc','--format','json','--exit-code-violations','-o',reports/'kicad-erc.json')
    run('export','netlist','--format','kicadxml','-o',reports/'kicad.xml')
    run('export','bom','-o',reports/'BOM.csv')
    run('export','pdf','--exclude-pdf-property-popups','-o',reports/(NAME+'.pdf'))
    audit(reports)
    if shutil.which('pdftoppm'):
        subprocess.run(['pdftoppm','-singlefile','-scale-to','2000','-png',reports/(NAME+'.pdf'),reports/NAME],check=True)
    print(root)


if __name__=='__main__':
    main()
