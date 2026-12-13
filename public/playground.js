(()=>{
const q=id=>document.getElementById(id);
function parse(s){
 const m=new Map();
 for(const [i,line] of s.split(/\n/).entries()){
  if(!line.trim())continue;
  const a=line.split(',').map(x=>x.trim());
  if(a.length!==2||!a[0]||!/^\d+(\.\d{1,2})?$/.test(a[1])||!Number.isSafeInteger(Math.round(Number(a[1])*100)))throw Error('Invalid row '+(i+1)+'. Use ID, amount with up to two decimals.');
  if(m.has(a[0]))throw Error('Duplicate ID: '+a[0]);
  m.set(a[0],Math.round(Number(a[1])*100));
 }
 return m;
}
q('match').onclick=()=>{
 try{
 const a=parse(q('ledger').value),b=parse(q('settled').value),results=[];let count=0;
 for(const [id,amount] of a){if(!b.has(id))results.push(id+': missing received record');else if(b.get(id)!==amount)results.push(id+': amount differs by '+((b.get(id)-amount)/100).toFixed(2));else count++}
 for(const id of b.keys())if(!a.has(id))results.push(id+': unexpected received record');
 q('matchout').textContent=count+' matched · '+results.length+' exceptions\n'+(results.join('\n')||'No exceptions in sample.');
 }catch(e){q('matchout').textContent=e.message;}
};
q('extract').onclick=()=>{
 const fields={};for(const key of ['Invoice','Date','Vendor','Amount']){const match=q('doc').value.match(new RegExp('^'+key+':\\s*(.+)$','mi'));fields[key.toLowerCase()]=match?match[1].trim():null}
 q('docout').textContent=JSON.stringify(fields,null,2)+'\nRule-based demo. Verify fields manually.';
};
q('estimate').onclick=()=>{
 const inputs=['volume','manual','after'].map(q);
 if(inputs.some(el=>el.value.trim()===''||!el.checkValidity())){q('timeout').textContent='Enter valid non-negative values within the indicated limits.';return}
 const [n,b,a]=inputs.map(el=>Number(el.value));const h=n*(b-a)/60;
 q('timeout').textContent=(h>=0?h.toFixed(1)+' hours potentially saved each week':(-h).toFixed(1)+' additional hours per week')+'\n'+(Math.abs(h)*52).toFixed(1)+' hours '+(h>=0?'saved':'added')+' annually, assuming 52 identical weeks. Excludes implementation and review time.';
};
})();