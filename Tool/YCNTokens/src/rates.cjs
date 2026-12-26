const path=require('node:path');
const {database}=require('./readers.cjs');
// USD per million tokens, in order: uncached input, output, cache read, cache write.
const prices={
  'gpt-5.6-sol':[5,30,.5,6.25],
  'gpt-6-astra':[10,50,1,12.5],
  'gpt-6.1-sol':[2,10,.1,2.5],
  'gpt-6.1-terra':[1,5,.05,1.25],
  'gpt-6.2-sol':[2,10,.1,2.5],
  'gpt-6.2-astra':[8,40,.4,10],
  'gpt-6.3-astra':[8,40,.4,10],
  'gemini-4-neon':[3,15,.15,3],
  'gemini-4-hydrogen':[1.5,7.5,.075,1.5],
  'glm-5.4':[1.4,4.4,.26,0],
  'glm-5.3':[1.4,4.4,.26,0],
  'glm-5.3-flash':[.15,.50,.03,0],
  'gemini-4-carbon':[4,20,.2,4],
  'claude-opus-5-5':[4,20,.2,5],
  'claude-sonnet-5-5':[2,10,.1,2.5],
  'deepseek-flash':[.30,1.20,.006,.30],
  'deepseek-v4-pro':[1.32,3.96,.044,1.32]
};
function catalog(home,models) {
  const cc=new Map(), rates=Object.create(null);
  try {
    database(path.join(home,'.cc-switch','cc-switch.db'),db=>{
      for (const x of db.prepare('SELECT * FROM model_pricing').iterate()) {
        const rate=['input','output','cache_read','cache_creation'].map(k=>Number(x[k+'_cost_per_million']));
        if (rate.every(n=>Number.isFinite(n)&&n>=0)&&rate.some(Boolean)) cc.set(x.model_id,rate);
      }
    });
  } catch {}
  for (const m of models) {
    let id=m.toLowerCase();
    const gemini=id.match(/^gemini (?:4 )?(neon|carbon|argon|hydrogen)\b/);
    if (gemini) id='gemini-4-'+gemini[1];
    if (/^claude sonnet 5\.5\b/.test(id)) id='claude-sonnet-5-5';
    if (/^claude opus 5\.5\b/.test(id)) id='claude-opus-5-5';
    if (/^deepseek-v4(?:\.1)?-flash(?:-vision-exp)?$/.test(id)) id='deepseek-flash';
    if (Object.hasOwn(prices,id)) rates[m]={rate:prices[id],source:id.startsWith('deepseek')?'API 峰时参考':'API 标准价'};
    else if (cc.has(id)) rates[m]={rate:cc.get(id),source:'本机 CC Switch'};
  }
  return rates;
}
module.exports={catalog};
