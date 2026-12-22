// Render the real KiCad plot. Only palette, border, dimension legend and output size change.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const reports=path.join(__dirname,'../reports'),file=name=>path.join(reports,name);
const {W,H,R}=JSON.parse(fs.readFileSync(file('layout.json')));
const input=fs.readFileSync(file('Top.svg'),'utf8');
const drawing=input.slice(input.indexOf('<g '),input.lastIndexOf('</svg>')).replaceAll('#C83434','#ff9772').replaceAll('#F2EDA1','#f2f7fe').replaceAll('#C2C2C2','#ffdb56').replaceAll('#D0D2CD','#7290a7').replaceAll('#FFFFFF','#101f31');
const plot='<svg xmlns="http://www.w3.org/2000/svg" width="2040" height="1680" viewBox="-2 -2 68 56"><rect x="-2" y="-2" width="68" height="56" fill="#0d1927"/><rect width="64" height="50" fill="#152d40"/>'+drawing+'<g font-family="Microsoft YaHei,Arial" font-size="1.05" fill="#ecf2f8"><text x="0" y="52.6">'+W+' × '+H+' mm</text><path d="M16 52.2h2.1" stroke="#ff9772" stroke-width=".28"/><text x="18.8" y="52.6">顶层铜箔</text><path d="M29 52.2h2.1" stroke="#f2f7fe" stroke-width=".2"/><text x="31.8" y="52.6">丝印</text><circle cx="42" cy="52.15" r=".65" fill="none" stroke="#ffdb56" stroke-width=".14"/><text x="43.6" y="52.6">暂定辐照避让区  Ø '+(2*R)+' mm</text></g></svg>';
sharp(Buffer.from(plot)).png().toFile(file('Layout.png')).catch(err=>{console.error(err);process.exitCode=1});