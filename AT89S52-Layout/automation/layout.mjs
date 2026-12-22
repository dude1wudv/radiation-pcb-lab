import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const lib=s=>import(pathToFileURL(path.resolve(s)).href);
const {projectFromNativeFiles,projectNativeFiles}=await lib('lib/project.ts');
const {pcbUpdateFootprintIds,updatePCBFromSchematic}=await lib('lib/pcb-sync.ts');
const {padPosition,footprintPoint}=await lib('lib/pcb-layout.ts');
const {parseSExpr,writeSExpr,quote,child,children,val}=await lib('lib/sexpr.ts');
const {createPCBRouter}=await lib('lib/pcb-routing.ts');
const native=(await lib('electron/native-project.cjs')).default;
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),design=path.join(root,'design'),name='AT89S52-Min';
const share=process.argv[2]||process.env.LOCALAPPDATA+'/Programs/KiCad/10.0/share/kicad';
const write=(file,data)=>fs.writeFileSync(path.join(root,file),data);
const packet=await native.readNativeProject(path.join(design,name+'.kicad_pro'));
packet.files=packet.files.filter(f=>!f.name.endsWith('.kicad_pcb'));
const project=projectFromNativeFiles(packet),sch=project.schematic;
const sources=new Map(pcbUpdateFootprintIds(sch).map(id=>{const [folder,file]=id.split(':'); const footprint=parseSExpr(fs.readFileSync(path.join(share,'footprints',folder+'.pretty',file+'.kicad_mod'),'utf8'));return [id,{id,footprint}]}));
const {board:b,warnings}=updatePCBFromSchematic(sch,undefined,sources);
const ref=f=>sch.parts.find(p=>p.id===f.symbolId).ref;
const parts=Object.fromEntries(b.footprints.map(f=>[ref(f),f]));
const net=id=>b.nets.find(n=>n.id===id)?.name;
assert.deepEqual(warnings,[]);
assert.equal(b.footprints.length,15);
assert.equal(b.nets.length,19);
b.layers=['F.Cu','In1.Cu','In2.Cu','B.Cu']; b.thickness=1.6;
const W=64,H=50,R=8,origin={x:140,y:100},pt=(x,y)=>({x:origin.x+x,y:origin.y+y});
const uid=()=>crypto.randomUUID(), round=v=>Number(v.toFixed(5));
const rect=(w,h)=>[pt(-w,-h),pt(w,-h),pt(w,h),pt(-w,h)];
function line(start,end,layer='F.SilkS',width=.16){b.graphics.push({id:uid(),start,end,layer,width})}
const edges=rect(W/2,H/2);
edges.forEach((p,i)=>line(p,edges[(i+1)%4],'Edge.Cuts',.05));
function textAt(value,x,y,s=1,rotation=0){const start=pt(x,y); b.graphics.push({id:uid(),kind:'text',start,end:start,layer:'F.SilkS',width:0,text:{value,rotation,size:{x:s,y:s},thickness:round(s*.16)}})}
// Use outward-rounded courtyard bounds, including the two semicircles of HC49.
function bounds(f){const ps=f.graphics.filter(g=>g.layer==='F.CrtYd').flatMap(g=>[g.start,g.end,g.mid].filter(Boolean)).map(p=>footprintPoint(f,p));
 const xs=ps.map(p=>p.x-origin.x),ys=ps.map(p=>p.y-origin.y);
 assert(ps.length); const bb=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
 if(f===parts.Y1){bb[0]=Math.min(bb[0],f.x-origin.x-8.39);bb[2]=Math.max(bb[2],f.x-origin.x+3.51)}
 return bb.map(round)}
const distance=([l,t,r,d])=>Math.hypot(Math.max(l,-r,0),Math.max(t,-d,0));
const placed=[];
function place(id,x,y,rot,dx,dy,step=0){const f=parts[id];
 for(let i=0;i<=80;i++){
  Object.assign(f,pt(x,y),{rotation:rot}); const box=bounds(f),[l,t,r,d]=box;
  const clear=placed.every(({box:[a,c,e,g]})=>r+.45<=a||d+.45<=c||l>=e+.45||t>=g+.45);
  if(clear&&(id==='U1'||distance(box)>=R+1.1)&&l>=-W/2+1&&r<=W/2-1&&t>=-H/2+1&&d<=H/2-1){
    const gr=f.graphics.find(g=>g.text?.property==='Reference');const p=footprintPoint({x:0,y:0,rotation:-rot},{x:dx,y:dy});gr.start=gr.end=p;Object.assign(gr.text,{size:{x:.9,y:.9},thickness:.14,rotation:-rot});
    placed.push({id,x:round(x),y:round(y),rot,box,clearance:round(distance(box))});return;
  }
  if(!step)break;y=round(y+step);
 } throw Error('No placement for '+id+JSON.stringify(bounds(f)))}
place('U1',0,0,0,-6,-6.2);
place('J1',-27,-21,0,-2.8,1.27);
place('J2',-27,-12,0,-2.8,6.35);
place('J3',-13.5,20,180,0,2.8);
place('SW1',-21.5,20.5,180,-3.25,2.3);
place('RN1',4.5,-17,0,10.16,-2.65);
place('C1',-.15,-8,180,-3.5,0,-.25);
place('C2',-.15,placed.at(-1).y-3.15,180,-3.5,0,-.25);
place('Y1',.44,9,180,4.9,0,.25);
const yc=placed.at(-1).y+5.2;
place('C3',.44,yc,-90,2.4,0,.25);
place('C4',-4.44,yc,-90,-2.4,0,.25);
place('C5',-24.05,4,180,5.7,0);
place('R1',-24.0875,6.75,0,5.7375,0);
place('D1',-23.35,9.5,0,5.0,0);
place('R2',-25.9125,12.25,0,7.5625,0);
const pad=(key)=>{const [id,no,i=0]=key.split('.'),f=parts[id],p=f.pads.filter(p=>p.number===no)[+i];assert(p,key);return {...padPosition(f,p),netId:p.netId}};
const runs=[];
function join(a,z,width=.24,viaPoints=[],flip=false){
 const src=pad(a),netId=src.netId,layer='F.Cu',dst=typeof z==='string'?pad(z):z;
 assert(netId && netId===dst.netId,a+' '+z);
 const router=createPCBRouter(b,{netId,layer,width,clearance:.2});
 let last=src;const path=[{x:last.x,y:last.y}];
 for(const item of [...viaPoints.map(([x,y])=>pt(x,y)),dst]){
   const result=router.route(last,item,'45',flip);
   if(result.blocked) throw Error([a,JSON.stringify(z),JSON.stringify(item),result.message].join(' '));
   path.push(...result.points.slice(1)); last=item;
 }
 assert(!router.validate(path),a+': '+router.validate(path));
 let length=0;
 for(let i=1;i<path.length;i++) {
  const start=path[i-1],end=path[i]; length+=Math.hypot(start.x-end.x,start.y-end.y);
  b.tracks.push({id:uid(),start,end,width,layer,netId});
 }
 runs.push({a,z:typeof z==='string'?z:'via',net:net(netId),width,length:round(length),path:path.map(p=>[round(p.x-origin.x),round(p.y-origin.y)])});
}
function tap(a,x,y,width=.4){const netId=pad(a).netId; const v={...pt(x,y),id:uid(),diameter:.65,drill:.3,netId};b.vias.push(v);join(a,v,width)}
tap('U1.38',.8,-8.85,.45);join('C1.1',b.vias.at(-1),.45);
join('C1.1','C2.1',.55); tap('C1.2',-1.1,-8.85);tap('C2.2',-1.1,-14.8);join('C1.2','C2.2',.5);
tap('U1.29',7.35,-.8);tap('U1.16',-.8,7.15);tap('U1.17',.25,7.15);
join('U1.15','Y1.1',.25,[[-1.6,7.6]]);join('U1.14','Y1.2',.25,[[-2.4,7.6]]);
for(const i of [1,2]){const cap='C'+(i+2); join('Y1.'+i,cap+'.1',.25);tap(cap+'.2',i===1?.44:-4.44,yc+2.4)}
for(let i=0;i<8;i++){
 const pin=37-i;
 const entry=i<4?[[1.6+.8*i,-7.65+.2*i]]:[[7.1+.72*(i-4),-4+.8*(i-4)]];
 join('U1.'+pin,'RN1.'+(i+2),.23,entry);
}
for(let i=1;i<=4;i++)join('U1.'+i,'J2.'+(1+i),.25,[[-8.6-1.05*(i-1),-4+.8*(i-1)]]);
join('U1.5','J3.2',.25,[[-10.1,-.8],[-15.8,4.9],[-15.8,15.16]]);
join('U1.7','J3.1',.25,[[-9,.8],[-11.2,3],[-11.2,17.7]]);
join('J2.5','C5.2',.28,[[-25,-.3]]);join('C5.2','R1.1',.28);join('R1.1','D1.1',.28);join('D1.1','R2.2',.28);
tap('C5.1',-21.7,4);tap('R1.2',-21.7,6.75);tap('D1.2',-20,9.5);
join('SW1.2.1','SW1.2',.35);join('R2.1','SW1.2.1',.35,[],true);
// Bench connectors only. The east side remains free of motherboard assignments.
for(const [i,s] of ['+5V','GND'].entries()) textAt(s,-22.9,-21+i*2.54,.95);
for(const [i,s] of ['VREF','MOSI','MISO','SCK','RST','GND'].entries())textAt(s,-22.45,-12+i*2.54,.86);
for(const [i,s] of ['TX','RX','GND'].entries())textAt(s,-9.9,20-i*2.54,.86);
textAt('UART',-13.5,12,.9);textAt('ISP',-27,-15.15,.9);textAt('RESET',-24.75,13.92,.84);
textAt('AT89S52',20.75,16.3,1.85);textAt('DUT   /   REV A',20.75,20.3,1.02);
line(pt(12.6,18.4),pt(28.9,18.4),'F.SilkS',.23);
for(const s of [-1,1]){
 line(pt(8.4*s,0),pt(9.85*s,0));line(pt(9.1*s,-.42),pt(9.1*s,.42));
}
for(const [layer,label] of [['In1.Cu','GND'],['In2.Cu','+5V']]){
 b.zones.push({id:uid(),netId:b.nets.find(n=>n.name===label).id,layer,outline:rect(W/2-.45,H/2-.45),clearance:.25,minThickness:.25,thermalGap:.3,thermalBridge:.4,padConnection:'thru_hole_only',fillEnabled:true});
}
const pcb=projectNativeFiles({...project,pcb:b},name+'.kicad_pro').files.find(f=>f.name.endsWith('.kicad_pcb'));
// Preserve KiCad's own library graphics (notably fp_rect), pin semantics and local net names.
const {parts:props,links}=JSON.parse(fs.readFileSync(path.join(root,'reports/bindings.json'),'utf8'));
const tree=parseSExpr(pcb.source),names=new Map(),seen=new Set(),models=[];
for(const f of children(tree,'footprint')){
 const ref=val(children(f,'property').find(p=>val(p)==='Reference'),2),attributes=props[ref];
 assert.equal(val(f),attributes.Footprint);
 const nativeFP=structuredClone(sources.get(val(f)).footprint);
 for(let i=f.length-1;i>1;i--) if(f[i][0].startsWith('fp_')||f[i][0]==='model')f.splice(i,1);
 for(const item of nativeFP.slice(2))if(item[0].startsWith('fp_')||item[0]==='model'){
   if(item[0]==='model'){
    const file=share+'/3dmodels'+val(item).split('}').at(-1);assert(fs.existsSync(file),file);models.push([ref,path.basename(file)]);
   }
   f.push(item);
 }
 for(const field of ['Datasheet','Description']){
   const p=children(f,'property').find(a=>val(a)===field);
   if(p)p[2]=quote(attributes[field]||'');
   else f.push(['property',quote(field),quote(attributes[field]||''),['at','0','0','0'],['layer',quote('F.Fab')],['hide','yes'],['effects',['font',['size','1','1']]]]);
 }
 for(const p of children(f,'pad')){
  const key=ref+'.'+val(p),binding=links[key];assert(binding,key);seen.add(key);
  const oldNet=val(child(p,'net'));
  if(oldNet){assert(!binding.net.startsWith('unconnected-')); assert(!names.has(oldNet)||names.get(oldNet)===binding.net,key);names.set(oldNet,binding.net)}
  else {assert(binding.net.startsWith('unconnected-'),key);binding.net=binding.net.replaceAll('/','{slash}');p.push(['net',quote(binding.net)]);tree.splice(tree.indexOf(children(tree,'footprint')[0]),0,['net',String(children(tree,'net').length+1),quote(binding.net)])}
  if(binding.pinfunction)p.push(['pinfunction',quote(binding.pinfunction)]);
  if(binding.pintype)p.push(['pintype',quote(binding.pintype)]);
 }
}
assert.equal(seen.size,Object.keys(links).length);assert.equal(names.size,19);assert.equal(new Set(names.values()).size,19);assert.equal(models.length,15);
function rename(node){if(node[0]==='net'){
 const key=val(node,node.length-1);if(names.has(key))node[node.length-1]=quote(names.get(key));
 }else for(const sub of node)if(Array.isArray(sub))rename(sub)}
rename(tree);
// Mechanical guide, never printed on the board.
tree.push(['gr_circle',['center',String(origin.x),String(origin.y)],['end',String(origin.x+R),String(origin.y)],['stroke',['width','0.12'],['type','dash']],['fill','no'],['layer',quote('Dwgs.User')]]);
write('design/'+pcb.name,writeSExpr(tree)+'\n');

write('reports/layout.json',JSON.stringify({W,H,R,origin,placed,runs,models,segmentCount:b.tracks.length,layers:b.layers,viaCount:b.vias.length},null,2));
console.log('OpenPE routed',b.tracks.length,'segments and',b.vias.length,'vias');
