'use strict';
const $=id=>document.getElementById(id);
const nativeHost=initial.native ? window.chrome.webview : null;
const esc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const num=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const compact=n=>{for(const [d,s] of [[1e9,'B'],[1e6,'M'],[1e3,'K']]) if(n>=d)return num(n/d)+s;return num(n)};
function applyTheme(theme) {
  document.documentElement.dataset.theme=theme;
  nativeHost?.postMessage({type:'theme',dark:theme==='dark'});
  const label=theme==='dark'?'浅色':'暗色';
  $('theme').querySelector('span').textContent=label;
  $('theme').title='切换到'+label+'模式';
  $('theme').setAttribute('aria-label',$('theme').title);
}
applyTheme(document.documentElement.dataset.theme);
$('theme').onclick=()=>{
  const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
  applyTheme(theme);
  try { localStorage.setItem('ycntokens-theme',theme); } catch {}
};
window.addEventListener('storage',e=>{
  if(e.key==='ycntokens-theme') applyTheme(e.newValue==='light'?'light':'dark');
});
let data=initial, live=initial.live, range='30', view='total', by='detail', page=0, shown=[], details=[], pref={};
try {pref=JSON.parse(localStorage.getItem('meter-v1'))||{}}catch{}
pref.rates??={};pref.bills??={};pref.fx||=7;
function persist(){
  try{localStorage.setItem('meter-v1',JSON.stringify(pref))}
  catch{alert('当前浏览器不允许本地存储，修改仅本次有效。')}
}
function options(id,items,placeholder){
  const old=$(id).value;
  $(id).innerHTML='<option value="">'+placeholder+'</option>'+items.map(t=>'<option>'+esc(t)+'</option>').join('');
  if(items.includes(old))$(id).value=old;
}
function lists(){
  options('tool',data.status.map(s=>s.tool),'全部工具');
}
function dateAdd(date,n) {
  const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);
}
function dates() {
  const t=data.today;
  if(range==='custom')return;
  $('end').value=range==='-1'?dateAdd(t,-1):t;
  $('start').value=range==='month'?t.slice(0,8)+'01':range==='all'?data.rows.reduce((a,r)=>a<r.date?a:r.date,t):dateAdd(t,range==='-1'?-1:range==='0'?0:1-Number(range));
}
function selected(id,key,active){
  $(id).querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b.dataset[key]===active));
}
const color=t=>'var(--tool-'+data.status.findIndex(s=>s.tool===t)+',#888)';
const dot=t=>'<span class="dot" style="background:'+color(t)+'"></span>';
const keyFor=r=>JSON.stringify([r.date,r.tool,r.model]);
const currency=()=>$('currency').value;
const amount=(usd,c=currency())=>usd*(c==='CNY'?pref.fx:1);
const money=(usd,c=currency())=>{const v=amount(usd,c);return (c==='CNY'?'¥':'$')+v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:v>0&&v<.1?6:2})};
const blank=()=>({input:0,output:0,read:0,write:0,count:0,credits:0,total:0,cost:0,unknown:0,actual:0,billed:0,known:0});
function add(a,b){for(const k of Object.keys(blank()))a[k]+=b[k];return a}
const sum=rows=>rows.reduce(add,blank());
function grouped(rows,key) {
  const groups=new Map();
  for(const r of rows){
    const k=key(r);if(!groups.has(k))groups.set(k,{...r,...blank()});
    add(groups.get(k),r);
  }
  return [...groups.values()];
}
function calculate(r) {
  const t={...blank(),...r,total:r.input+r.output+r.read+r.write};
  const rate=pref.rates[r.model]??data.rates[r.model]?.rate;
  if(r.kind==='actual'){t.actual=r.usd;t.billed=1}
  if(r.kind==='reported'&&!pref.rates[r.model]){t.cost=r.usd;t.source='工具记录'}
  else if(Array.isArray(rate)){
    t.cost=((r.input*rate[0]+r.read*rate[2]+r.write*rate[3])*(r.long?2:1)+r.output*rate[1]*(r.long?1.5:1))/1e6;
    t.source=pref.rates[r.model]?'自定义':data.rates[r.model].source;
  }else{t.unknown=t.total;t.source='未定价'}
  t.known=t.total-t.unknown;
  return t;
}
function reconcile(r){
  const bill=pref.bills[keyFor(r)];
  if(bill){r.actual=bill.value/(bill.currency==='CNY'?pref.fx:1);r.billed=1}
  return r;
}
const estimate=r=>!r.total?'—':!r.known?'未定价':money(r.cost)+(r.unknown?' *':'');
const svg=i=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="'+[
  'M2 12h5l3-9 4 18 3-9h5','M4 20V12M12 20V4M20 20V8','M12 2V22M18 6H9a4 4 0 0 0 0 8h6a3 3 0 0 1 0 6H6','M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6M9 13h5'][i]+'"/></svg>';
function metrics(all,s) {
  const today=sum(all.filter(r=>r.date===data.today));
  const pct=s.total?num(100*s.known/s.total)+'%':'—';
  const entries=[
    ['今日 Token',num(today.total),'含缓存读 '+compact(today.read)+' · 估算 '+estimate(today)],
    ['所选时段 Token',num(s.total),num(s.count)+' 条用量 · 缓存读取 '+compact(s.read)],
    ['API 估算 · '+currency(),estimate(s),'已定价 Token 占比 '+pct],
    ['已记录实付',s.billed?money(s.actual):'—',(s.billed?'已记录 '+num(s.billed)+' 项':'暂无账单记录')+(s.credits?' · '+num(s.credits)+' 积分':'')]
  ];
  $('metrics').innerHTML=entries.map(([k,v,n],i)=>'<div class="metric">'+svg(i)+k+'<b>'+v+'</b><small>'+n+'</small></div>').join('');
}
function chart(rows) {
  const a=$('start').value,b=$('end').value;
  const days=[];
  const map=new Map();
  for(const r of rows){
    if(!map.has(r.date))map.set(r.date,[]);
    map.get(r.date).push(r);
  }
  for(let d=a;d<=b;d=dateAdd(d,1)){
    const parts=grouped(map.get(d)||[],r=>r.tool);
    days.push({d,parts,...sum(parts)});
  }
  const max=Math.max(...days.map(r=>r[view]),1);
  const label=n=>view==='total'?compact(n):money(n);
  const step=Math.max(1,Math.ceil(days.length/($('chart').clientWidth<420?4:8)));
  let html=[0,.25,.5,.75,1].map(k=>'<div class="line" style="top:calc((100% - 26px) * '+(1-k)+')"><span>'+label(k*max)+'</span></div>').join('');
  for(const [i,r] of days.entries()) {
    const height=r[view]?Math.max(.9,r[view]*100/max):0;
    const parts=r.parts.filter(p=>p[view]>0).map(p=>'<span style="background:'+color(p.tool)+';height:'+100*p[view]/r[view]+'%"></span>').join('');
    const text=i%step===0?'<em>'+r.d.slice(5).replace('-','/')+'</em>':'';
    html+='<button class="bar '+(data.today===r.d?'current':'')+'" aria-label="'+r.d+' '+(view==='cost'?estimate(r):num(r.total))+'"><i style="height:'+height+'%">'+parts+'</i>'+text+'</button>';
  }
  $('chart').innerHTML=html;
  $('chart').querySelectorAll('button').forEach((e,i)=>{
    const r=days[i],tip=$('tip');
    e.onmousemove=ev=>{
      tip.innerHTML='<b>'+r.d+'</b><br>'+num(r.total)+' Token · '+estimate(r)+r.parts.map(x=>'<br>'+dot(x.tool)+x.tool+'　'+(view==='cost'?estimate(x):num(x.total))).join('');
      tip.hidden=false;tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-6,ev.clientX+12))+'px';
      tip.style.top=Math.max(4,Math.min(innerHeight-tip.offsetHeight-8,ev.clientY+14))+'px';
    };
    e.onmouseleave=()=>tip.hidden=true;
    e.onclick=()=>{tip.hidden=true;range='custom';$('start').value=$('end').value=r.d;by='detail';refresh()};
  });
  $('legend').innerHTML=data.status.filter(s=>rows.some(r=>r.tool===s.tool)).map(s=>'<span class="key">'+dot(s.tool)+s.tool+'</span>').join('')||'所选日期暂无记录';
}
function tools(rows,s) {
  $('tools').innerHTML=data.status.map(({tool,files},i)=>{
    const a=sum(rows.filter(r=>r.tool===tool)),pct=s.total?100*a.total/s.total:0;
    return '<button class="toolrow" data-i="'+i+'" title="'+num(a.total)+' Token · '+estimate(a)+'"><span class="tname">'+dot(tool)+tool+
      '<span class="track"><i style="width:'+pct+'%;background:'+color(tool)+'"></i></span></span><span>'+(files?'<strong>'+compact(a.total)+'</strong><small>'+num(pct)+'%</small>':'<small>未发现记录</small>')+'</span></button>';
  }).join('');
  $('tools').querySelectorAll('button').forEach((e,i)=>e.onclick=()=>{
    const t=data.status[i].tool;$('tool').value=$('tool').value===t?'':t;refresh()
  });
}
function table() {
  const detail=by==='detail',size=15,n=Math.max(1,Math.ceil(shown.length/size));
  page=Math.min(page,n-1);
  const headers=[...(by!=='model'?['日期']:[]),...(by!=='date'?['工具 / 模型']:[]),'总 Token','普通输入','缓存读','缓存写','输出','估算费用','实付','积分'];
  $('table').innerHTML='<thead><tr>'+headers.map(h=>'<th class="'+(h.includes('模型')?'left':'')+'">'+h+'</th>').join('')+'</tr></thead><tbody>'+
    (shown.slice(page*size,(page+1)*size).map((r,i)=>{
      const idx=page*size+i;
      return '<tr>'+(by!=='model'?'<td><button class="link date" data-id="'+idx+'">'+r.date+'</button></td>':'')+
        (by!=='date'?'<td class="left"><b>'+esc(r.model)+'</b><small>'+dot(r.tool)+r.tool+'</small></td>':'')+
        '<td><b>'+num(r.total)+'</b></td>'+['input','read','write','output'].map(k=>'<td>'+num(r[k])+'</td>').join('')+
        '<td class="money">'+estimate(r)+(by!=='date'?'<small>'+esc(r.source)+'</small>':'')+'</td><td>'+
        (detail?'<button class="link bill" data-id="'+idx+'">'+(r.billed?money(r.actual):'＋ 录入')+'</button>':r.billed?money(r.actual):'—')+
        '</td><td>'+(r.credits?num(r.credits):'—')+'</td></tr>';
    }).join('')||'<tr><td class="empty" colspan="10">这个时段没有匹配的用量记录</td></tr>')+'</tbody>';
  $('table').querySelectorAll('.date').forEach(e=>e.onclick=()=>{
    range='custom';$('start').value=$('end').value=shown[e.dataset.id].date;by='detail';refresh()
  });
  $('table').querySelectorAll('.bill').forEach(e=>e.onclick=()=>billEditor(shown[e.dataset.id]));
  $('foot').innerHTML='<span>共 '+shown.length+' 行　·　输出已含推理 Token</span><span>'+(page+1)+' / '+n+' <button id="prev" '+(!page?'disabled':'')+'>上一页</button><button id="next" '+(page>=n-1?'disabled':'')+'>下一页</button></span>';
  $('prev').onclick=()=>{page--;table()};$('next').onclick=()=>{page++;table()};
}
function refresh(reset=true) {
  if(reset)page=0;
  selected('ranges','range',range);selected('mode','view',view);selected('group','by',by);
  const all=grouped(data.rows.filter(r=>!$('tool').value||r.tool===$('tool').value).map(calculate),keyFor).map(reconcile);
  details=all.filter(r=>r.date>=$('start').value&&r.date<=$('end').value).sort((a,b)=>b.date.localeCompare(a.date)||b.total-a.total);
  shown=by==='detail'?details:by==='date'?grouped(details,r=>r.date):grouped(details,r=>JSON.stringify([r.tool,r.model])).sort((a,b)=>b.total-a.total);
  const s=sum(details),missing=new Set(details.filter(r=>r.unknown).map(r=>r.model)).size;
  $('sync').textContent=(live?'本机同步 ':'离线快照 ')+new Date(data.updated).toLocaleTimeString('zh-CN',{hour12:false});
  $('subtitle').textContent=data.today+'　·　'+data.status.filter(s=>s.tokens).length+' 个工具有历史用量　·　'+(live?'每分钟更新':'双击启动脚本可更新');
  const errors=data.status.reduce((n,x)=>n+x.errors+x.skipped,0);
  $('notice').innerHTML=(errors?'<span class="warn">有 '+errors+' 项读取异常，请查看数据来源。</span> ':'')+
    (missing?'<span class="warn">* '+missing+' 个模型未定价，涉及 '+num(s.unknown)+' Token，已从估算中排除。</span> ':'')+
    (currency()==='CNY'?'按 1 美元 ≈ '+pref.fx+' 元换算。 ':'')+'实付只汇总已记录金额，积分单列。';
  metrics(all,s);renderQuotas();chart(details);tools(details,s);table();
}
function modal(title,html){
  $('title').textContent=title;$('content').innerHTML=html;$('dialog').showModal();
}
function billEditor(r){
  const key=keyFor(r),b=pref.bills[key];
  modal('录入实付金额','<p>'+r.date+'　'+r.tool+'　'+esc(r.model)+'</p><p>填入当天此工具和模型的合计实付金额。清空后保存即可撤销手动记录。</p>'+
    '<div class="actions"><input id="value" type="number" min="0" step="any" placeholder="金额"><select id="unit"><option>USD</option><option>CNY</option></select><button class="primary" id="save">保存</button></div>');
  $('unit').value=b?.currency||currency();$('value').value=b?.value??'';
  $('save').onclick=()=>{
    if(!$('value').reportValidity())return;
    if($('value').value==='')delete pref.bills[key];
    else pref.bills[key]={value:Number($('value').value),currency:$('unit').value};
    persist();$('dialog').close();refresh(false);
  };
}
function prices(){
  const ms=[...new Set(data.rows.filter(r=>r.kind!=='reported').map(r=>r.model))].sort((a,b)=>Number(!!data.rates[a])-Number(!!data.rates[b])||a.localeCompare(b));
  modal('单价设置','<p>每百万 Token 的美元价格。填写全部四项可覆盖参考价，清空整行恢复默认。桌面版、浏览器和快照分别保存设置，备份包含已保存的单价、主题、汇率和实付。</p>'+
    '<label>1 美元 ≈ <input type="number" min="0.0001" step="any" required id="fx" value="'+pref.fx+'"> 元　<span class="muted">手动换算，非实时汇率</span></label>'+
    '<div class="scroll"><table><thead><tr><th>模型 / 参考来源</th><th>普通输入</th><th>输出</th><th>缓存读</th><th>缓存写</th></tr></thead><tbody>'+
    ms.map((m,i)=>'<tr><td>'+esc(m)+'<small>'+esc(data.rates[m]?.source||'未定价')+'</small></td>'+[0,1,2,3].map(j=>'<td><input type="number" min="0" step="any" id="r'+i+'-'+j+'" value="'+(pref.rates[m]?.[j]??'')+'" placeholder="'+(data.rates[m]?.rate[j]??'—')+'"></td>').join('')+'</tr>').join('')+
    '</tbody></table></div><div class="row"><div class="actions"><button id="backup">备份设置</button><button id="restore">导入设置</button><input id="settingsFile" type="file" accept=".json" hidden></div><span id="invalid" class="warn"></span><button id="save" class="primary">保存设置</button></div>');
  $('backup').onclick=()=>saveAs('YCNTokens-settings.json',JSON.stringify({app:'YCNTokens',version:1,theme:document.documentElement.dataset.theme,pref}),true);
  $('restore').onclick=()=>$('settingsFile').click();
  $('settingsFile').onchange=async event=>{
    const file=event.target.files[0];
    if(!file)return;
    event.target.value='';
    try {
      if(file.size>5*1024*1024)throw Error();
      const result=readBackup(JSON.parse(await file.text()));
      if(!confirm('导入 '+Object.keys(result.pref.rates).length+' 个模型的单价和 '+Object.keys(result.pref.bills).length+' 项实付记录？同名项将使用备份值。'))return;
      pref={...result.pref,rates:{...pref.rates,...result.pref.rates},bills:{...pref.bills,...result.pref.bills}};
      persist();applyTheme(result.theme);localStorage.setItem('ycntokens-theme',result.theme);
      $('currency').value=pref.currency;$('dialog').close();refresh();
    }catch{$('invalid').textContent='请选择有效的 YCNTokens 备份文件'}
  };
  $('save').onclick=()=>{
    if(!$('fx').reportValidity())return;
    const rates=Object.assign(Object.create(null),pref.rates);
    for(const [i,m] of ms.entries()){
      const fields=[0,1,2,3].map(j=>$('r'+i+'-'+j));
      if(fields.some(x=>!x.reportValidity()))return;
      if(fields.every(x=>x.value===''))delete rates[m];
      else if(fields.some(x=>x.value==='')){$('invalid').textContent='请填齐 '+m+' 的四项单价';return}
      else rates[m]=fields.map(x=>Number(x.value));
    }
    pref.rates=rates;pref.fx=Number($('fx').value);persist();$('dialog').close();refresh(false);
  };
}
function statusDialog(){
  const codex=data.status.find(s=>s.tool==='Codex');
  const current=sum(details);
  const wb=data.rows.filter(r=>r.tool==='WorkBuddy').reduce((n,r)=>n+r.credits,0);
  const oc=data.status.find(s=>s.tool==='OpenCode').tokens;
  let checks='<p>所选时段共 '+num(current.total)+' Token，其中缓存读取 '+num(current.read)+'，扣除缓存读取后为 '+num(current.total-current.read)+'。日志用量包含重复参与推理的上下文，不能直接换算为订阅额度。</p>';
  if(codex?.restores)checks+='<p>Codex 全部记录中已排除 '+codex.restores+' 条会话恢复快照，共 '+num(codex.restoredTokens)+' Token。有独立用量记录的上下文压缩和自动审查请求仍计入统计。</p>';
  if(data.checks.wb!=null)checks+='<p>WorkBuddy 逐条日志共 '+num(wb)+' 积分，会话汇总为 '+num(data.checks.wb)+' 积分，相差 '+num(Math.abs(data.checks.wb-wb))+' 积分。明细仅统计逐条日志中的积分。</p>';
  if(data.checks.oc && oc!==data.checks.oc)checks+='<p>OpenCode 逐条日志与会话汇总相差 '+num(Math.abs(data.checks.oc-oc))+' Token。看板采用可按日期和模型归类的逐条日志。</p>';
  modal('数据来源','<p>更新时间　'+new Date(data.updated).toLocaleString('zh-CN')+'　·　按本机时区统计</p><div class="scroll"><table><thead><tr><th>工具</th><th>文件</th><th>最近用量</th><th>历史 Token</th><th>状态</th></tr></thead><tbody>'+
    data.status.map(s=>'<tr><td>'+dot(s.tool)+s.tool+'</td><td>'+s.files+'</td><td>'+(s.last||'—')+'</td><td>'+num(s.tokens)+'</td><td>'+(s.errors||s.skipped?s.errors+' 个文件异常 / 跳过 '+s.skipped+' 条':s.tokens?'已读取':s.files?'暂无用量':'未发现记录')+'</td></tr>').join('')+
    '</tbody></table></div><p>总 Token = 普通输入 + 缓存读取 + 缓存写入 + 输出。用量以本机日志为准。Antigravity 按本地元数据解析。</p>'+
    '<p>API 估算按参考单价或工具记录计算。GPT 长上下文按单次输入超过 272,000 处理，输入和缓存乘 2，输出乘 1.5。DeepSeek 采用峰时参考价。订阅、优惠、免费额度和 WorkBuddy 积分可能使实际费用不同。</p>'+
    checks+'<p>点击明细里的“录入”可以登记实付。数据和自定义单价仅在本机使用。</p>');
}
function readBackup(x){
  const valid=n=>Number.isFinite(n)&&n>=0;
  const moneyUnit=u=>['CNY','USD'].includes(u);
  if(x?.app!=='YCNTokens'||x.version!==1||!['light','dark'].includes(x.theme))throw Error();
  const {fx,currency='USD',rates,bills}=x.pref;
  if(!valid(fx)||!fx||!moneyUnit(currency))throw Error();
  const result={fx,currency,rates:Object.create(null),bills:Object.create(null)};
  for(const [name,rate] of Object.entries(rates)){
    if(!Array.isArray(rate)||rate.length!==4||!rate.every(valid)||name in Object.prototype)throw Error();
    result.rates[name]=rate;
  }
  for(const [key,bill] of Object.entries(bills)){
    const parts=JSON.parse(key);
    if(!Array.isArray(parts)||parts.length!==3||!valid(bill.value)||!moneyUnit(bill.currency))throw Error();
    result.bills[key]={value:bill.value,currency:bill.currency};
  }
  return {pref:result,theme:x.theme};
}
function saveAs(name,content,settings=false){
  if(nativeHost){nativeHost.postMessage({type:'save',name,content,settings});return}
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([settings?content:'\ufeff'+content],{type:settings?'application/json':'text/csv;charset=utf-8'}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function exportCSV(){
  const lines=[['日期','工具','模型','总Token','普通输入','缓存读','缓存写','输出含推理','用量条数','估算USD','实付USD','估算CNY','实付CNY','积分','定价来源','USD兑CNY']];
  for(const r of details)lines.push([r.date,r.tool,r.model,r.total,r.input,r.read,r.write,r.output,r.count,r.known?r.cost.toFixed(8):'',r.billed?r.actual.toFixed(8):'',r.known?(r.cost*pref.fx).toFixed(8):'',r.billed?(r.actual*pref.fx).toFixed(8):'',r.credits.toFixed(4),r.source,pref.fx]);
  const csv=lines.map(row=>row.map(x=>'"'+String(x).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n');
  saveAs('YCNTokens-'+$('start').value+'-'+$('end').value+'.csv',csv);
}
function nativeData(){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{nativeHost.removeEventListener('message',receive);reject(Error())},95000);
    function receive({data}){
      clearTimeout(timer);nativeHost.removeEventListener('message',receive);
      if(data.failed)reject(Error());else resolve(data);
    }
    nativeHost.addEventListener('message',receive);nativeHost.postMessage({type:'refresh'});
  });
}
async function update(){
  if(!live){location.reload();return}
  if($('update').disabled)return;
  $('update').disabled=true;$('sync').textContent='同步中…';
  try{
    if(nativeHost)data=await nativeData();
    else{
      const res=await fetch('/usage',{cache:'no-store'});
      if(!res.ok)throw Error();
      data=await res.json();
    }
    lists();dates();refresh(false);
  }catch{$('sync').textContent='同步失败，保留上次数据'}
  finally{$('update').disabled=false}
}
$('close').onclick=()=>$('dialog').close();
$('prices').onclick=prices;$('status').onclick=statusDialog;$('export').onclick=exportCSV;$('update').onclick=update;
$('currency').value=pref.currency||'USD';
$('currency').onchange=()=>{pref.currency=currency();persist();refresh(false)};
$('tool').onchange=()=>refresh();
for (const id of ['start','end']) {
  $(id).min='2020-01-01';$(id).max=data.today;
  $(id).onchange=()=>{
    const other=id==='start'?'end':'start';
    if(!$(id).value||!$(id).checkValidity()){$(id).value=$(other).value;return}
    if($('start').value>$('end').value)$(other).value=$(id).value;
    range='custom';refresh();
  };
}
$('ranges').onclick=e=>{if(e.target.dataset.range){range=e.target.dataset.range;dates();refresh()}};
$('group').onclick=e=>{if(e.target.dataset.by){by=e.target.dataset.by;refresh()}};
$('mode').onclick=e=>{if(e.target.dataset.view){view=e.target.dataset.view;refresh(false)}};
lists();dates();refresh();
if(nativeHost && (!data.quotas?.ag?.checked || Date.now()-data.quotas.ag.checked>=180000))
  setTimeout(update,800);
window.addEventListener('resize',()=>chart(details));
if(live)setInterval(()=>{
  if(!document.hidden&&!$('dialog').open)update();
  else if(initial.desktop)fetch('/ready',{cache:'no-store'}).catch(()=>{});
},60000);
