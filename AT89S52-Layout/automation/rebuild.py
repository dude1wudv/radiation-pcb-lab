from pathlib import Path
import argparse, subprocess, os, sys
root=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser(description='Regenerate the AT89S52 bench layout in this project copy')
p.add_argument('--openpe',type=Path,default=root.parent/'OpenPE')
p.add_argument('--kicad',type=Path,default=Path(os.environ.get('LOCALAPPDATA','.'))/'Programs/KiCad/10.0')
p.add_argument('--render',action='store_true')
a=p.parse_args()
cli=a.kicad.resolve()/'bin/kicad-cli.exe'
sch='design/AT89S52-Min.kicad_sch'
pcb='design/AT89S52-Min.kicad_pcb'
(root/'reports').mkdir(exist_ok=True)
def run(*args,cwd=root):
    subprocess.run(args,cwd=cwd,check=True)
run(cli,'sch','erc','--format','json','--exit-code-violations','-o','reports/erc.json',sch)
run(cli,'sch','export','netlist','--format','kicadxml','-o','reports/kicad.xml',sch)
run(sys.executable,'automation/bindings.py')
run('node','--import','tsx',root/'automation/layout.mjs',a.kicad.resolve()/'share/kicad',cwd=a.openpe)
run(cli,'pcb','drc','--refill-zones','--save-board','--schematic-parity','--format','json','--exit-code-violations','-o','reports/drc.json',pcb)
run(cli,'pcb','export','svg','--mode-single','--fit-page-to-board','--exclude-drawing-sheet','--layers','F.Cu,F.Silkscreen,Edge.Cuts,User.Drawings','-o','reports/Top.svg',pcb)
if a.render:
    for fn,rotation,w,h,zoom in [('Perspective','32,0,-24',2000,1530,.966),('Top3D','0,0,0',1800,1440,1.14)]:
        run(cli,'pcb','render','--width',str(w),'--height',str(h),'--quality','high','--background','opaque','--rotate',rotation,'--zoom',str(zoom),'-o',f'reports/{fn}.png',pcb)
    run(cli,'pcb','export','step','--force','--user-origin','140x100mm','-o','reports/AT89S52.step',pcb)
