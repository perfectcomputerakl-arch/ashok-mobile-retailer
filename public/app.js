function getDeviceId(){
  let id=localStorage.getItem('ashok_device_id');
  if(!id){id=crypto.randomUUID();localStorage.setItem('ashok_device_id',id)}
  return id
}

let t=localStorage.getItem('ashok_token')||'',me=null,products=[],cart={};
const $=x=>document.getElementById(x);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtD=v=>v?new Date(v.replace(' ','T')+(v.endsWith('Z')?'':'Z')).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'';

const SEEN_KEY='ashok_seen_offers';
const seenIds=()=>{try{return JSON.parse(localStorage.getItem(SEEN_KEY)||'[]')}catch{return[]}};
function markSeen(id){const s=seenIds();if(!s.includes(id)){s.push(id);localStorage.setItem(SEEN_KEY,JSON.stringify(s.slice(-200)))}}

async function api(p,o={}){
  let r=await fetch('/api'+p,{...o,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})}});
  let d=await r.json();
  if(!r.ok)throw Error(d.error||'Request failed');
  return d
}

async function login(e){
  e.preventDefault();
  try{
    let d=await api('/auth/login',{method:'POST',body:JSON.stringify({email:$('email').value,password:$('pass').value,device_id:getDeviceId()})});
    t=d.token;localStorage.setItem('ashok_token',t);me=d.user;show()
  }catch(x){$('err').textContent=x.message}
}
$('form').onsubmit=login;

async function show(){
  try{
    if(!me)me=(await api('/auth/me')).user;
    $('login').hidden=true;$('portal').hidden=false;
    $('identity').textContent=me.name;
    $('wm').textContent='ASHOK MOBILE • '+me.email+' • '+me.id;
    await catalog();
    await offers();
    await popupOffers();
  }catch{logout()}
}

function logout(){
  t='';me=null;localStorage.removeItem('ashok_token');
  $('portal').hidden=true;$('login').hidden=false;$('identity').textContent='';
  const p=document.getElementById('offerPop');if(p)p.remove();
}
$('logout').onclick=logout;

document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.tab').forEach(x=>x.hidden=true);
  $(b.dataset.tab).hidden=false;
  if(b.dataset.tab==='orders')orders();
  if(b.dataset.tab==='offers')offers();
});

async function catalog(){products=await api('/catalog');render()}

function render(){
  let q=$('search').value.toLowerCase();
  $('items').innerHTML=products
    .filter(p=>(p.combo_name+' '+p.combo_brand+' '+p.sku+' '+p.compatible_models.map(x=>x.model_name).join(' ')).toLowerCase().includes(q))
    .map(p=>`<article class="card"><b>${esc(p.combo_brand)}</b><h3>${esc(p.combo_name)}</h3><div class="price">₹${p.prices[0]?.unit_price??'—'}</div><p class="muted">${esc(p.sku)} • Stock ${p.quantity||0}</p><p>Compatible: ${p.compatible_models.map(x=>esc(x.brand)+' '+esc(x.model_name)).join(', ')}</p><p>${p.prices.map(x=>x.min_qty+'+: ₹'+x.unit_price).join(' | ')}</p><input id="q-${p.id}" type="number" min="1" value="1"><button onclick="add('${p.id}')">Add</button></article>`)
    .join('')
}
$('search').oninput=render;

window.add=id=>{
  cart[id]=(cart[id]||0)+Math.max(1,+$('q-'+id).value);
  $('submit').hidden=false
};

$('submit').onclick=async()=>{
  try{
    let r=await api('/orders',{method:'POST',body:JSON.stringify({items:Object.entries(cart).map(([combo_id,quantity])=>({combo_id,quantity}))})});
    alert('Order placed: '+r.order_id);
    cart={};$('submit').hidden=true;orders()
  }catch(e){alert(e.message)}
};

async function orders(){
  let d=await api('/orders');
  const L={pending:'Pending ⏳',confirmed:'Confirmed ✅',dispatched:'Dispatched 🚚',completed:'Completed ✔️',cancelled:'Cancelled ❌'};
  $('ordersList').innerHTML=d.results.map(x=>`<article class="card"><b>Order ${esc(x.id.slice(0,8))}</b><p>₹${x.total} • ${L[x.status]||esc(x.status)}</p><p class="muted">${fmtD(x.created_at)}</p></article>`).join('')||'No orders'
}

async function offers(){
  let d=await api('/offers');
  $('offersList').innerHTML=d.results.map(x=>`<article class="card"><h3>${esc(x.title)}</h3><p>${esc(x.message)}</p>${x.ends_at?`<p class="muted">Valid till: ${esc(fmtD(x.ends_at))}</p>`:''}</article>`).join('')||'No active offers'
}

function showOfferPopup(list){
  const old=document.getElementById('offerPop');if(old)old.remove();
  if(!list.length)return;
  const o=list[0];
  const box=document.createElement('div');
  box.id='offerPop';
  box.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px';
  box.innerHTML=`<div style="background:#fff;color:#222;max-width:360px;width:100%;border-radius:14px;padding:20px;box-shadow:0 10px 40px #0005;font-family:system-ui,sans-serif">
    <div style="font-size:12px;color:#ed1680;font-weight:bold;margin-bottom:6px">📢 SPECIAL OFFER</div>
    <h3 style="margin:0 0 8px;font-size:20px">${esc(o.title)}</h3>
    <p style="margin:0 0 10px;line-height:1.5">${esc(o.message)}</p>
    <p style="margin:0 0 16px;font-size:12px;color:#667">${o.ends_at?'Valid till: '+esc(fmtD(o.ends_at)):''}</p>
    <div style="display:flex;gap:8px">
      <button id="offerLater" style="flex:1;padding:11px;border:1px solid #ccc;background:#fff;border-radius:8px;color:#222">Baad mein</button>
      <button id="offerGot" style="flex:1;padding:11px;border:0;background:#1565c0;color:#fff;border-radius:8px">${list.length>1?'Agla offer':'Samajh gaya'}</button>
    </div>
  </div>`;
  document.body.appendChild(box);
  document.getElementById('offerLater').onclick=()=>box.remove();
  document.getElementById('offerGot').onclick=()=>{
    markSeen(o.id);
    box.remove();
    showOfferPopup(list.slice(1));
  };
}

async function popupOffers(){
  try{
    const d=await api('/offers');
    const s=seenIds();
    showOfferPopup((d.results||[]).filter(o=>!s.includes(o.id)));
  }catch{}
}

if(t)show();
