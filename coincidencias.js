(function(){
'use strict';
const fold=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
function distance(a,b){
 if(a===b)return 0;
 const d=Array.from({length:a.length+1},(_,i)=>[i]);
 for(let j=0;j<=b.length;j++)d[0][j]=j;
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
  const cost=a[i-1]===b[j-1]?0:1;
  let v=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+cost);
  if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,d[i-2][j-2]+1);
  d[i][j]=v;
 }
 return d[a.length][b.length];
}
const core='central centrales hub hub2 grabador grabadores canales camara camaras bullet bullets turret turrets domo domos motioncam motioncamoutdoor curtainprotect curtain detector detectores movimiento exterior exteriores interior interiores foto fotodetector humo demanda phod disco discos duro duros hdd ssd teras terabytes gigas gigabytes switch switches poe teclado sirena sirenas inundacion tarjeta microsd contacto magnetico alimentador repetidor ajax hikvision dahua safire toshiba seagate western negro negras negra blanco blancas blanco blancos'.split(' ');
const protect=new Set('quiero necesito ponme añadir añadirle una uno dos tres cuatro cinco seis siete ocho nueve diez para caso equipo material instalo instalacion montar hazmete presupuestar simple pequeña barato grande junto algunas varios otras tambien compatible recomendado mismo variante nueva quiero quiero decir grabar grabacion sin pero con urgente exacta cantidad unidades fuera dentro cortina cortinas calor agua pilas bateria baterias reemplazable reemplazables sellada selladas'.split(' '));
const rawTokens=s=>fold(s).match(/[a-z][a-z0-9]{2,24}/g)??[];
const digits=s=>(s.match(/\d+/g)??[]).join('|');
const refKey=s=>fold(s).replace(/[^a-z0-9]/g,'');
function build(rows){
 const freq=new Map(),important=new Set(core);
 for(const p of rows){
  const words=new Set(rawTokens([p.ref,p.brand,p.description,p.family].join(' ')));
  for(const w of words)freq.set(w,(freq.get(w)||0)+1);
 }
 for(const w of core)if(!freq.has(w))freq.set(w,0);
 const index=new Map(),memo=new Map();
 for(const w of freq.keys()){
  if(w.length<4)continue;
  const a=index.get(w[0])??[];a.push(w);index.set(w[0],a);
 }
 function one(w){
  if(w.length<4||w.length>25||freq.has(w)||protect.has(w)||/^\d/.test(w)||memo.size>2500)return w;
  if(memo.has(w))return memo.get(w);
  const scope=new Set([...(index.get(w[0])??[]),...(w.length>4?index.get(w[1])??[]:[])]);
  const limit=w.length>=8?2:1, nums=digits(w), options=[];
  for(const v of scope){
   if(Math.abs(w.length-v.length)>limit||digits(v)!==nums)continue;
   const d=distance(w,v);if(d>limit)continue;
   options.push({v,d,prefer:important.has(v)?1:0,f:freq.get(v)});
  }
  options.sort((a,b)=>a.d-b.d||b.prefer-a.prefer||b.f-a.f);
  const [a,b]=options;
  const tied=b&&a.d===b.d&&a.prefer===b.prefer&&b.f>=a.f*.65;
  const result=!a||tied||(!a.prefer&&a.f<2)?w:a.v;
  memo.set(w,result);return result;
 }
 return {
  interpret(input){
   const changes=new Map();
   const text=String(input).replace(/[\p{L}][\p{L}\p{N}]*(?:[-_/][\p{L}\p{N}]+)*/gu,raw=>{
    if(/[-_/]/.test(raw))return raw;
    const w=fold(raw),next=one(w);
    if(w!==next)changes.set(raw,next);
    return w===next?raw:next;
   });
   return {text,changes:[...changes].map(([from,to])=>({from,to}))};
  },
  approximateRef(input,source=rows){
   const q=refKey(input);if(q.length<7||q.length>32||!digits(q))return [];
   return source.map(p=>({p,key:refKey(p.ref)})).filter(({key})=>digits(key)===digits(q)&&Math.abs(key.length-q.length)<=2)
    .map(x=>({...x,d:distance(q,x.key)})).filter(x=>x.d>0&&x.d<=(q.length>=11?2:1))
    .sort((a,b)=>a.d-b.d||a.p.ref.localeCompare(b.p.ref)).slice(0,5).map(x=>x.p);
  }
 };
}
const api={build,distance};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof window!=='undefined')window.ajaxCoincidencias=api;
})();
