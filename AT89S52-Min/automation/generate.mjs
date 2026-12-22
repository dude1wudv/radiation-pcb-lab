// Run from the installed OpenPE checkout with Node 24 and tsx. No desktop or provider required.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL, fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const load = file => import(pathToFileURL(path.resolve(file)).href);
const {emptyCircuit, materializeSymbol, pinPositions, fmt} = await load('lib/circuit.ts');
const {createLibraryPart, parseLibrary, resolveSymbol, unitGraphics} = await load('lib/library.ts');
const {createProject, projectNativeFiles, projectFromNativeFiles} = await load('lib/project.ts');
const {runSchematicERC} = await load('lib/schematic-erc.ts');
const {exportSchematicNetlist} = await load('lib/schematic-netlist-export.ts');
const {child, children, val, quote:q, writeSExpr, parseSExpr} = await load('lib/sexpr.ts');
const native = (await load('electron/native-project.cjs')).default;
const script = path.dirname(fileURLToPath(import.meta.url));
const name='AT89S52-Min', root=path.resolve(process.argv[2]), dir=path.join(root,'design');
const reports=path.join(root,'reports');
const share=process.argv[3];
const write=(where,file,data)=>fs.writeFileSync(path.join(where,file),data,'utf8');
const id = key => createHash('sha256').update(name+'/'+key).digest('hex').slice(0,32)
  .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.+)$/, '$1-$2-5$3-a$4-$5');
const grid = n => +fmt(n*1.27);
const P=(x,y)=>({x:grid(x),y:grid(y)});
const xy=(x,y)=>[fmt(grid(x)),fmt(grid(y))];
const d=emptyCircuit(); d.id=id('sheet');d.title=name;d.noConnects=[];
const refs=new Map(), rawLibs=new Map(), fpLibs=new Set(), drawings=[];
const at=(x,y,angle=0)=>['at',...xy(x,y),String(angle)];
const fx=(size,align='left',bold=false)=>['effects',['font',['size',String(size),String(size)],...(bold?[['bold','yes']]:[])],...(align?[['justify',align]]:[])];
const prop=(key,value,x,y,hidden=false)=>['property',q(key),q(value),at(x,y),...(hidden?[['hide','yes']]:[]),fx(1.27,'')];
const footprint='Package_QFP:TQFP-44_10x10mm_P0.8mm';
const mcu='AT89S52-24AU';
// Physical numbering from Atmel 1919D section 2.2 (44A TQFP), top view.
const pins=JSON.parse(fs.readFileSync(path.join(script,'44A.json'),'utf8'));
assert.equal(pins.length,44);
const left=[[29,-29],[4,-24],[15,-18],[14,-14],...[40,41,42,43,44,1,2,3].map((n,i)=>[n,-8+i*2]),...[5,7,8,9,10,11,12,13].map((n,i)=>[n,13+i*2])];
const right=[...Array.from({length:8},(_,i)=>[37-i,-30+2*i]),...Array.from({length:8},(_,i)=>[18+i,-10+2*i]),[26,11],[27,14],[6,21],[28,24],[39,27]];
const pin=(n,x,y,a)=>{
 const type=({4:'bidirectional',6:'no_connect',14:'output',15:'input',16:'power_in',17:'power_in',26:'output',27:'bidirectional',28:'no_connect',29:'input',38:'power_in',39:'no_connect'})[n]||'bidirectional';
 return ['pin',type,'line',at(x,y,a),['length','5.08'],['name',q(pins[n-1].replace('ALE / /PROG','ALE/~{PROG}').replaceAll(' ','')),fx(1.27,'')],['number',q(String(n)),fx(1.1,'')]];
};
const u=['symbol',q(mcu),['pin_names',['offset','1.27']],['exclude_from_sim','no'],['in_bom','yes'],['on_board','yes'],
 prop('Reference','U',-12,39),prop('Value',mcu,-10,36),prop('Footprint',footprint,0,0,true),
 prop('Datasheet','https://ww1.microchip.com/downloads/en/DeviceDoc/doc1919.pdf',0,0,true),prop('Description','8051 MCU, 8 KB ISP Flash, 44A TQFP, 24 MHz',0,0,true),
 ['symbol',q(mcu+'_0_1'),['rectangle',['start',...xy(-16,34)],['end',...xy(16,-34)],['stroke',['width','0.254'],['type','default']],['fill',['type','background']]]],
 ['symbol',q(mcu+'_1_1'),pin(38,0,38,270),pin(16,-3,-38,90),pin(17,3,-38,90),...left.map(([n,y])=>pin(n,-20,-y,0)),...right.map(([n,y])=>pin(n,20,-y,180))]];
const usrc=writeSExpr(['kicad_symbol_lib',['version','20251024'],['generator',q('openpe')],u])+'\n';
rawLibs.set('DUT',parseLibrary(usrc));
function part(ref,libId,value,x,y,fp,angle=0){
  const [lib,key]=libId.split(':');
  if(!rawLibs.has(lib)) rawLibs.set(lib,parseLibrary(fs.readFileSync(path.join(share,'symbols',lib+'.kicad_sym'),'utf8')));
  const sym=d.libraries[libId]??=resolveSymbol(rawLibs.get(lib),key,lib);
  const c=createLibraryPart(d,sym,grid(x),grid(y));
  Object.assign(c,{id:id(ref),ref,value,rotation:angle});
  if(fp){
    c.fields.Footprint=fp;
    const [lib,base]=fp.split(':');fpLibs.add(lib);
    const mod=parseSExpr(fs.readFileSync(path.join(share,'footprints',lib+'.pretty',base+'.kicad_mod'),'utf8'));
    const pads=[...new Set(children(mod,'pad').map(a=>val(a)).filter(Boolean))].sort();
    const ids=unitGraphics(sym,1).flatMap(a=>children(a,'pin')).map(a=>val(child(a,'number'))).sort();
    assert.deepEqual(ids,pads,ref+' pin / pad discrepancy');
  }
  c.raw=materializeSymbol(d,c);
  const pinDefs=unitGraphics(sym,1).flatMap(s=>children(s,'pin'));
  const positions=pinPositions(c,sym); const map={};
  pinDefs.forEach((p,i)=>{const num=val(child(p,'number'));map[num]=positions[i];c.raw.push(['pin',q(num),['uuid',q(id(ref+'/'+num))]]);});
  assert(!refs.has(ref));refs.set(ref,map);d.parts.push(c);return c;
}
function fields(c,x,y,dx=0,dy=2.3,align='left'){
  for(const [i,key] of ['Reference','Value'].entries()){
    const el=children(c.raw,'property').find(p=>val(p)===key);
    el.splice(3,el.length-3,at(x+dx*i,y+dy*i,c.rotation%180),fx(1.27,align,i===0));
  }return c;
}
const pinAt=(ref,n)=>{const pt=refs.get(ref)?.[n];assert(pt,ref+'.'+n);return pt;};
function wire(...pts){for(let i=1;i<pts.length;i++){
 const a=pts[i-1], b=pts[i];assert((a.x===b.x)!==(a.y===b.y),'non-Manhattan wire '+JSON.stringify([a,b]));
 d.wires.push({id:id('w'+d.wires.length),a,b});}}
function dot(x,y){d.junctions.push({...P(x,y),id:id('j'+d.junctions.length)});}
function label(pt,text,rotation=0){d.labels.push({...pt,id:id('l'+d.labels.length),text,rotation});}
function stub(ref,num,x,text,left=true){const a=pinAt(ref,num),b={x:grid(x),y:a.y};wire(a,b);label(b,text,left?0:180);}
function nc(n){d.noConnects.push({...pinAt('U1',n),id:id('nc'+n)});}
let serial=0;
function pwr(key,x,y){const flag=key==='PWR_FLAG';const ref=(flag?'#FLG':'#PWR')+String(++serial).padStart(3,'0');
 const c=part(ref,'power:'+key,key,x,y);const prop=children(c.raw,'property').find(p=>val(p)==='Value');
 prop.splice(3,prop.length-3,at(x,y+(key==='GND'?3.5:-3.3)),fx(flag?1.05:1.27,''));return pinAt(ref,1);}
function note(text,x,y,size=1.27,bold=false){drawings.push(['text',q(text),['exclude_from_sim','no'],at(x,y),fx(size,'left',bold),['uuid',q(id('text'+drawings.length))]]);}
function line(x,y,end,w=.18){drawings.push(['polyline',['pts',['xy',...xy(x,y)],['xy',...xy(end,y)]],['stroke',['width',String(w)],['type','solid']],['fill',['type','none']],['uuid',q(id('line'+drawings.length))]]);}
const header=(text,x,y,end)=>{note(text,x,y,1.72,true);line(x,y+2.6,end);};
// A4 landscape. All design coordinates are integer multiples of the 50 mil grid.
const cap='Capacitor_SMD:C_0805_2012Metric', res='Resistor_SMD:R_0805_2012Metric';
const headerFP=n=>'Connector_PinHeader_2.54mm:PinHeader_1x0'+n+'_P2.54mm_Vertical';
const V=(x,y)=>pwr('+5V',x,y), G=(x,y)=>pwr('GND',x,y);
note('AT89S52-24AU    /    台架最小系统',14,15,2.8,true);
note('DUT   01      /      TQFP-44      /      5 V      /      REV A',157,15,1.52,true);
line(14,19,219,.38);
header('01   供电与去耦',14,25,72);
header('02   本地时钟',14,66,72);
header('03   上电与手动复位',14,101,72);
header('04   单片机与 P0 上拉',81,25,170);
header('05   台架调试',177,25,219);
fields(part('U1','DUT:'+mcu,mcu,119,76,footprint),103,36.5);
wire(pinAt('U1',38),V(119,34));
wire(pinAt('U1',29),P(95,47),V(95,43));
wire(pinAt('U1',16),P(116,117),P(119,117),P(122,117),pinAt('U1',17));
wire(P(119,117),G(119,120));dot(119,117);
for(const [n,t] of [[4,'RST'],[15,'XTAL1'],[14,'XTAL2'],[1,'MOSI'],[2,'MISO'],[3,'SCK'],[5,'RXD'],[7,'TXD']])stub('U1',n,83,t);
for(const n of [40,41,42,43,44,8,9,10,11,12,13,18,19,20,21,22,23,24,25,26,27])nc(n);
fields(part('RN1','Device:R_Network08','8 x 10k',157,54,'Resistor_THT:R_Array_SIP9',270),162.5,52);
wire(pinAt('RN1',1),V(161,42));
for(let i=0;i<8;i++)wire(pinAt('U1',37-i),pinAt('RN1',2+i));
note('内部程序存储器',82,36,1.27);note('EA 接 +5V',82,39,1.27);
note('P0 为开漏端口',145,67);note('RN1 的 1 脚为公共端',145,70);
note('6 / 28 / 39',146,99,1.27,true);note('封装空脚',146,102);
// J1 is the only bench supply. Flags document external drivers for the two rails.
fields(part('J1','Connector_Generic:Conn_01x02','5V IN',21,43,headerFP(2)),24,42);

wire(pinAt('J1',1),P(15,43),P(15,35),P(24,35),P(35,35),P(49,35),P(62,35));
wire(pinAt('J1',2),P(15,45),P(15,53),P(24,53),P(35,53),P(49,53),P(62,53));
wire(P(35,35),V(35,32));dot(35,35);wire(P(35,53),G(35,55));dot(35,53);
for(const [ref,x,value] of [['C1',49,'100 nF'],['C2',62,'4.7 uF']]){
 fields(part(ref,'Device:C',value,x,44,cap),x+2.5,43);
 wire(P(x,35),pinAt(ref,1));wire(P(x,53),pinAt(ref,2));if(x===49){dot(x,35);dot(x,53);}
}
pwr('PWR_FLAG',24,35);pwr('PWR_FLAG',24,53);dot(24,35);dot(24,53);
note('J1 单独供电。C1 靠近 U1 的 38 脚。',14,61,1.17);
// Crystal and symmetric load capacitors.
fields(part('Y1','Device:Crystal','11.0592 MHz',42,78,'Crystal:Crystal_HC49-U_Vertical'),42,71,0,2.5,'');
for(const [i,x] of [29,55].entries()){
 const ref='C'+(3+i);fields(part(ref,'Device:C','27 pF',x,85,cap),x+3,84);
 wire(pinAt('Y1',1+i),P(x,78),pinAt(ref,1));dot(x,78);
 const end=P(i?68:16,78);wire(P(x,78),end);label(end,'XTAL'+(1+i),i?180:0);
 wire(pinAt(ref,2),P(x,91));
}
wire(P(29,91),P(42,91),P(55,91));dot(42,91);wire(P(42,91),G(42,92));
// RST is active high. D1 clamps negative RST excursions on power removal.
fields(part('C5','Device:C','4.7 uF',27,116,cap),30,115);
fields(part('R1','Device:R','10k',27,131,res),30,130);
fields(part('D1','Device:D_Schottky','BAT54W',45,131,'Diode_SMD:D_SOD-123',270),48,130);
fields(part('SW1','Switch:SW_Push','RESET',55,111,'Button_Switch_THT:SW_PUSH_6mm'),55,105.5,0,2,'');
fields(part('R2','Device:R','1k',64,117,res),66,116);
wire(V(27,109),P(27,111),pinAt('C5',1));dot(27,111);
wire(P(27,111),pinAt('SW1',1));wire(pinAt('SW1',2),P(64,111),pinAt('R2',1));
wire(pinAt('C5',2),P(27,124),pinAt('R1',1));
wire(P(16,124),P(27,124),P(45,124),P(64,124),pinAt('R2',2));dot(27,124);dot(45,124);label(P(16,124),'RST');
wire(P(45,124),pinAt('D1',1));wire(pinAt('D1',2),P(45,138),P(27,138),pinAt('R1',2));dot(27,138);wire(P(27,138),G(27,140));
note('高电平复位。上电时序需在样板上实测。',14,149,1.22);
// J2 is deliberately a straight six-pin 8051 header. J3 carries no supply.
fields(part('J2','Connector_Generic:Conn_01x06','ISP 8051',205,47,headerFP(6)),208,46);
wire(pinAt('J2',1),P(195,43),V(195,39));
for(const [n,t] of [[2,'MOSI'],[3,'MISO'],[4,'SCK'],[5,'RST']])stub('J2',n,181,t);
wire(pinAt('J2',6),P(195,53),G(195,55));
note('1 脚仅作目标电压参考',178,63);note('RST 高有效，SCK < 691.2 kHz',178,66.5);
note('自定义线序，按脚号接线',178,70);
fields(part('J3','Connector_Generic:Conn_01x03','UART',205,85,headerFP(3)),208,84);
stub('J3',1,181,'TXD');stub('J3',2,181,'RXD');wire(pinAt('J3',3),P(195,87),G(195,90));
note('5 V 逻辑电平，收发交叉',178,98);note('断电时外接设备须高阻',178,101.5);
header('06   母板接口待定',177,111,219);
note('FMC 针号、电平和方向待确认',178,119);note('本版只接台架电源与调试口',178,123);
line(81,127,170);note('引脚依据    AT89S52   1919D   §2.2     /     44A',81,131,1.22);
note('16、17 脚均接地。未用 I/O 标记为不连接。',81,135,1.22);
d.original=['kicad_sch',['version','20260306'],['generator',q('openpe')],['uuid',q(d.id)],['title_block',['title',q(name)],['rev',q('A')],['company',q('DUT   /   8051 bench evaluation')]],...drawings,['sheet_instances',['path',q('/'),['page',q('1')]]]];
const project=createProject(d);const packet=projectNativeFiles(project,name+'.kicad_pro');
const symTable=['sym_lib_table',['version','7']], fpTable=['fp_lib_table',['version','7']];
function tableEntry(key,uri){return ['lib',['name',q(key)],['type',q('KiCad')],['uri',q(uri)],['options',q('')],['descr',q('')]];}
for(const lib of rawLibs.keys())symTable.push(tableEntry(lib,lib==='DUT'?'${KIPRJMOD}/symbols/DUT.kicad_sym':'${KICAD10_SYMBOL_DIR}/'+lib+'.kicad_sym'));
for(const lib of fpLibs)fpTable.push(tableEntry(lib,'${KICAD10_FOOTPRINT_DIR}/'+lib+'.pretty'));
fs.mkdirSync(path.join(dir,'symbols'),{recursive:true});fs.mkdirSync(reports,{recursive:true});
write(dir,'symbols/DUT.kicad_sym',usrc);write(dir,'sym-lib-table',writeSExpr(symTable)+'\n');write(dir,'fp-lib-table',writeSExpr(fpTable)+'\n');
for(const f of packet.files)write(dir,f.name,f.source);
const saved=await native.readNativeProject(path.join(dir,packet.entry));
const reopened=projectFromNativeFiles(saved);const c=reopened.schematic;
assert.equal(c.parts.length,d.parts.length);assert.equal(c.noConnects.length,21);
const erc=runSchematicERC(c);write(reports,'openpe-erc.json',JSON.stringify(erc,null,2));
write(reports,'openpe.xml',exportSchematicNetlist(reopened));
console.log('OpenPE',c.parts.length,'symbols,',c.wires.length,'wires,',c.labels.length,'labels,',c.noConnects.length,'NC marks,',erc.issues.length,'issues');
if (!erc.complete||erc.issues.length){console.error(erc.issues.slice(0,4).map(x=>[x.ruleId,x.message]));process.exitCode=1;}
