const periods=[[300,'5 小时'],[10080,'每周']];
let selectedGroup='',quotaSettings={};
try {quotaSettings=JSON.parse(localStorage.getItem('ycn-quotas-v1'))||{};selectedGroup=quotaSettings.group||''}catch{}
function saveQuotaSettings(){
  try{localStorage.setItem('ycn-quotas-v1',JSON.stringify(quotaSettings))}
  catch{alert('额度设置仅本次有效。')}
}
const qtime=ms=>new Date(ms).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
function countdown(ms){
  const min=Math.ceil(ms/60000),hours=Math.floor(min/60);
  return (hours>=24?Math.floor(hours/24)+' 天 ':'')+(hours?hours%24+' 小时 ':'')+min%60+' 分';
}
function matchesGroup(model,group){
  if(!group)return true;
  const match=group.match(/gemini|claude|gpt|third.party|其他|第三方|neon|carbon|hydrogen|argon/gi)||[];
  const tags=match.some(t=>/neon|carbon|hydrogen|argon/i.test(t))?match.filter(t=>/neon|carbon|hydrogen|argon/i.test(t)):match;
  return tags.some(t=>/third.party|其他|第三方/i.test(t)?!/gemini/i.test(model):model.toLowerCase().includes(t.toLowerCase()));
}
function quotaValue(card,mins){
  const config=quotaSettings[card.key]?.[mins]||{}, live=card.sample?.windows?.[mins];
  const manual=config.remaining!=null&&config.reset>Date.now()&&(!live||config.at>card.sample.at||(live.reset!=null&&live.reset<=Date.now()));
  const w=manual?config:live||config;
  const at=manual||!live?config.at:card.sample.at, reset=w.reset, left=w.remaining;
  const result={at,reset,left,manual:!!manual,expired:!!reset&&reset<=Date.now(),basis:'待估算'};
  if(left==null||result.expired)return result;
  const usage=data.quotas?.usage?.[card.tool]||[];
  let spent=0,missing=0;
  for(const [time,model,input,output,read,write,long] of usage){
    if(!reset||!at||time<reset-mins*60000||time>at||time>=reset||!matchesGroup(model,card.group))continue;
    const row=calculate({input,output,read,write,long,model,kind:'rate'});
    spent+=row.cost;missing+=row.unknown;
  }
  Object.assign(result,{spent,missing});
  if(config.budget>0){
    result.usd=config.budget*left/100;result.basis='自定满额';
  }else if(left===0){
    result.usd=0;result.basis='额度耗尽';
  }else if(left<=95&&spent>0){
    result.usd=spent*left/(100-left);result.basis='按本期用量';
  }
  return result;
}
function quotaCards(){
  const q=data.quotas||{},ag=q.ag||{},groups=ag.groups||[];
  if(!groups.some(g=>g.name===selectedGroup))selectedGroup=groups[0]?.name||'';
  const group=groups.find(g=>g.name===selectedGroup);
  return [{key:'codex-'+(q.codex?.plan||''),tool:'Codex',sample:q.codex},
    {key:'ag-'+(selectedGroup||'manual'),tool:'Antigravity',group:selectedGroup,groups,
      sample:group?{windows:group.windows,at:ag.at}:null,error:ag.error}];
}
function quotaCell(card,mins,label){
  const v=quotaValue(card,mins);
  const ok=v.left!=null&&!v.expired, pct=ok?num(v.left)+'%':'—';
  const time=v.reset&&!v.expired?qtime(v.reset)+' 重置':'';
  return '<div class="qcell '+(ok&&v.left<=15?'low':'')+'"><div class="row">'+label+'剩余<strong>'+pct+'</strong></div>'+
    '<div class="track" role="img" aria-label="'+label+'剩余 '+pct+'"><i style="width:'+(ok?v.left:0)+'%"></i></div>'+
    '<div class="row">预计剩余<b>'+(ok&&v.usd!=null?'≈ '+money(v.usd):ok?'待估算':'—')+'</b></div>'+
    '<small>'+(time|| (v.expired?'重置时间已过':ok?'官方未提供重置时间':'重置时间待同步'))+'</small><small>'+
    (time?'还有 '+countdown(v.reset-Date.now()):v.expired?'等待新的额度记录':'暂无倒计时')+'</small></div>';
}
function renderQuotas(){
  const cards=quotaCards();
  $('quotas').innerHTML=cards.map((card,i)=>{
    const options=card.groups?.length?'<select aria-label="Antigravity 额度组" id="qgroup">'+card.groups.map(g=>'<option'+(g.name===selectedGroup?' selected':'')+'>'+esc(g.name)+'</option>').join('')+'</select>':'';
    const plan=card.sample?.plan;
    const values=periods.map(([m])=>quotaValue(card,m));
    const note=values.some(v=>v.manual)?'手动记录':card.sample?(card.error?'同步失败 · 上次 ':i?'官方 CLI ':'本机日志 ')+qtime(card.sample.at):i?(card.error||'等待官方额度数据'):'等待 Codex 用量记录';
    return '<section class="quota '+(i?'ag':'')+'"><div class="row"><h2>'+card.tool+(plan?'<span>'+esc(plan)+'</span>':'')+'</h2>'+options+'</div>'+
      '<div class="qbody">'+periods.map(([mins,label])=>quotaCell(card,mins,label)).join('')+'</div>'+
      '<div class="row qfoot"><span class="qmsg">'+esc(note)+(values.some(v=>v.usd!=null)?' · API 等价值':'')+'</span>'+
      '<button class="link" data-quota="'+i+'">额度详情与设置 ↗</button></div></section>';
  }).join('');
  if($('qgroup'))$('qgroup').onchange=e=>{selectedGroup=quotaSettings.group=e.target.value;saveQuotaSettings();renderQuotas()};
  $('quotas').querySelectorAll('[data-quota]').forEach(b=>b.onclick=()=>quotaDialog(cards[+b.dataset.quota]));
}

function quotaDialog(card){
  const config=quotaSettings[card.key]||{};
  const asInput=t=>t?new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16):'';
  const rows=periods.map(([m,label])=>{
    const v=quotaValue(card,m);
    return '<tr><td>'+label+'</td><td>'+(v.at?qtime(v.at):'—')+'</td><td>'+(v.spent!=null?money(v.spent):'—')+'</td><td>'+num(v.missing||0)+'</td><td>'+v.basis+'</td><td>'+(v.usd!=null?money(v.usd):'—')+'</td></tr>'
  }).join('');
  modal(card.tool+' 额度'+(card.group?' · '+esc(card.group):''),
    (card.tool==='Antigravity'?'<p>'+esc(card.error||'使用 Google 官方 agy usage 查询当前登录账号，按模型组分别显示。')+' 可在下方录入官方面板显示的剩余比例与重置时间。</p>':'<p>从最近的 Codex 日志读取套餐和额度。使用 Codex 后会更新，其他设备的用量可能造成偏差。</p>')+
    '<div class="scroll"><table><thead><tr><th>周期</th><th>记录时间</th><th>本期已估算</th><th>未定价 Token</th><th>依据</th><th>预计剩余</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<p class="qhelp">按本期本机已定价费用 × 剩余比例 ÷ 已用比例推算。已用不足 5%、缺少时间或没有可计价用量时显示“待估算”。金额仅作 API 等价参考，两个周期相互重叠，不能相加。周期按重置时间回推，不受看板日期筛选影响。</p>'+
    '<h2>校准估算</h2><p class="qhelp">满额参考价可单独填写，单位为美元。填写后按它乘以剩余比例计算，清空恢复自动估算。手动额度需要同时填比例和本地重置时间，新同步的官方记录优先。</p>'+
    '<form id="qform">'+periods.map(([m,label])=>{
      const c=config[m]||{},active=quotaValue(card,m).manual;
      return '<div class="qsetup"><b>'+label+'</b><label>满额参考价 USD<input id="budget'+m+'" type="number" min="0.0001" max="10000000" step="any" placeholder="自动估算" value="'+(c.budget||'')+'"></label>'+
        '<label>手动剩余 %<input id="left'+m+'" type="number" step="any" min="0" max="100" placeholder="自动同步" value="'+(active?c.remaining:'')+'"></label>'+
        '<label>手动重置时间<input id="reset'+m+'" type="datetime-local" value="'+(active?asInput(c.reset):'')+'"></label></div>'
    }).join('')+'<div class="row"><span class="warn" id="qinvalid"></span><button class="primary" type="submit">保存额度设置</button></div></form>');
  $('qform').onsubmit=e=>{
    e.preventDefault();
    const next={};
    for(const [m,label] of periods){
      const b=$('budget'+m).value,p=$('left'+m).value,r=$('reset'+m).value;
      const reset=Date.parse(r),at=Date.now();
      if((p||r)&&(!p||!Number.isFinite(reset)||reset<=at||reset>at+m*60000+60000)){
        $('qinvalid').textContent=label+'请同时填写余额比例和周期内的未来时间';return;
      }
      next[m]={budget:b?Number(b):null,...(p?{remaining:Number(p),reset,at}:{})};
    }
    quotaSettings[card.key]=next;saveQuotaSettings();$('dialog').close();renderQuotas();
  };
}
setInterval(()=>{if(!document.hidden&&!$('dialog').open&&document.activeElement!==$('qgroup'))renderQuotas()},30000);
