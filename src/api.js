const enc=new TextEncoder(), dec=new TextDecoder();
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{'content-type':'application/json','cache-control':'no-store'}});
const uuid=()=>crypto.randomUUID();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function hash(p,salt=crypto.getRandomValues(new Uint8Array(16))){const k=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);return [b64(salt),b64(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:100000,hash:'SHA-256'},k,256))].join('.')}
async function verify(p,h){const [s,v]=h.split('.');return (await hash(p,un64(s))).split('.')[1]===v}
async function sign(p,secret){const k=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return b64(await crypto.subtle.sign('HMAC',k,enc.encode(p)))}
async function token(user,secret){const p=b64(enc.encode(JSON.stringify({id:user.id,email:user.email,name:user.name,role:user.role,dev:user.device_id||null,exp:Date.now()+28800000})));return p+'.'+await sign(p,secret)}
async function session(req,env){try{const t=(req.headers.get('authorization')||'').replace('Bearer ','');const [p,s]=t.split('.');if(!p||!s)return null;if(await sign(p,env.AUTH_SECRET)!==s)return null;const v=JSON.parse(dec.decode(un64(p)));if(v.exp<=Date.now())return null;if(v.role==='retailer'){const r=await env.DB.prepare('SELECT active,device_id FROM users WHERE id=?').bind(v.id).first();if(!r||!r.active||r.device_id!==v.dev)return null}return v}catch{return null}}
async function read(req){try{return await req.json()}catch{return {}}}

export async function api(req,env){
 const u=new URL(req.url), p=u.pathname, m=req.method;

 if(p==='/api/health') return json({ok:true});

 // ---------- LOGIN (bina session ke) ----------
 if(p==='/api/auth/login'&&m==='POST'){
   const b=await read(req);
   const email=String(b.email||'').trim().toLowerCase();
   const password=String(b.password||'');
   const adminEmail=String(env.ADMIN_EMAIL||'mdothelp@gmail.com').toLowerCase();

   let x=await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first();

   if(!x&&email===adminEmail&&password===env.ADMIN_PASSWORD){
     const id=uuid(), ph=await hash(password);
     await env.DB.prepare("INSERT INTO users(id,email,name,password_hash,role) VALUES(?,?,?,?,'admin')").bind(id,email,'Administrator',ph).run();
     x=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
   }

   if(!x||!x.active||!x.password_hash||!await verify(password,x.password_hash))
     return json({error:'Invalid login'},401);

   if(x.role==='retailer'){
     const did=String(b.device_id||'').trim();
     if(!did) return json({error:'Device ID required'},400);
     if(!x.device_id){
       await env.DB.prepare('UPDATE users SET device_id=? WHERE id=?').bind(did,x.id).run();
       x.device_id=did;
     } else if(x.device_id!==did){
       return json({error:'Ye ID doosre mobile par chal rahi hai. Admin se reset karwayein.'},403);
     }
   }

   return json({token:await token(x,env.AUTH_SECRET),user:{id:x.id,email:x.email,name:x.name,role:x.role}});
 }

 // ---------- SESSION CHECK ----------
 const s=await session(req,env);
 if(!s) return json({error:'Login required'},401);

 if(p==='/api/auth/me') return json({user:s});

 if(p==='/api/catalog'&&m==='GET'){
   const r=await env.DB.prepare('SELECT c.*,i.quantity FROM combos c LEFT JOIN inventory i ON i.combo_id=c.id WHERE c.active=1').all();
   const a=[];
   for(const c of r.results){
     const prices=await env.DB.prepare('SELECT min_qty,unit_price FROM price_slabs WHERE combo_id=? ORDER BY min_qty').bind(c.id).all();
     const models=await env.DB.prepare('SELECT brand,model_name FROM compatibility x JOIN models m ON m.id=x.model_id WHERE x.combo_id=?').bind(c.id).all();
     a.push({...c,prices:prices.results,compatible_models:models.results});
   }
   return json(a);
 }

 if(p==='/api/offers'&&m==='GET')
   return json(await env.DB.prepare("SELECT * FROM offers WHERE active=1 AND (starts_at IS NULL OR starts_at<=CURRENT_TIMESTAMP) AND (ends_at IS NULL OR ends_at>=CURRENT_TIMESTAMP)").all());

 if(p==='/api/orders'&&m==='GET'){
   const q=s.role==='admin'
     ? env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC')
     : env.DB.prepare('SELECT * FROM orders WHERE retailer_id=? ORDER BY created_at DESC').bind(s.id);
   return json(await q.all());
 }

 if(p==='/api/orders'&&m==='POST'){
   const b=await read(req);
   if(!Array.isArray(b.items)||!b.items.length) return json({error:'Cart is empty'},400);
   let total=0; const rows=[];
   for(const it of b.items){
     const qty=Math.floor(+it.quantity);
     if(qty<1) return json({error:'Invalid quantity'},400);
     const price=await env.DB.prepare('SELECT unit_price FROM price_slabs WHERE combo_id=? AND min_qty<=? ORDER BY min_qty DESC LIMIT 1').bind(it.combo_id,qty).first();
     const stock=await env.DB.prepare('SELECT quantity FROM inventory WHERE combo_id=?').bind(it.combo_id).first();
     if(!price||!stock||stock.quantity<qty) return json({error:'Price or stock unavailable'},409);
     total+=price.unit_price*qty;
     rows.push({combo_id:it.combo_id,qty,price:price.unit_price});
   }
   const oid=uuid();
   await env.DB.prepare('INSERT INTO orders(id,retailer_id,total) VALUES(?,?,?)').bind(oid,s.id,total).run();
   for(const r of rows){
     await env.DB.prepare('INSERT INTO order_items(id,order_id,combo_id,quantity,unit_price) VALUES(?,?,?,?,?)').bind(uuid(),oid,r.combo_id,r.qty,r.price).run();
     await env.DB.prepare('UPDATE inventory SET quantity=quantity-? WHERE combo_id=?').bind(r.qty,r.combo_id).run();
   }
   return json({ok:true,order_id:oid,total},201);
 }

 // ---------- ADMIN ROUTES ----------
 if(s.role==='admin'){
   if(p==='/api/admin/retailers'&&m==='GET')
     return json(await env.DB.prepare("SELECT id,email,name,active,device_id,created_at FROM users WHERE role='retailer'").all());

   if(p==='/api/admin/retailers'&&m==='POST'){
     const b=await read(req);
     if(!b.email||!b.name||String(b.password||'').length<10)
       return json({error:'Name, email and password (10+ chars) required'},400);
     try{
       const id=uuid();
       await env.DB.prepare("INSERT INTO users(id,email,name,password_hash,role) VALUES(?,?,?,?,'retailer')")
         .bind(id,String(b.email).trim().toLowerCase(),b.name,await hash(b.password)).run();
       return json({id,ok:true},201);
     }catch{
       return json({error:'Email already exists'},409);
     }
   }

   if(p==='/api/admin/retailers/status'&&m==='POST'){
     const b=await read(req);
     await env.DB.prepare("UPDATE users SET active=? WHERE id=? AND role='retailer'").bind(b.active?1:0,b.id).run();
     return json({ok:true});
   }

   if((p==='/api/admin/retailers/reset-device'||p==='/api/admin/device/reset')&&m==='POST'){
     const b=await read(req);
     await env.DB.prepare("UPDATE users SET device_id=NULL WHERE id=? AND role='retailer'").bind(b.id).run();
     return json({ok:true});
   }

   if(p==='/api/admin/orders/status'&&m==='POST'){
     const b=await read(req);
     const allowed=['pending','confirmed','dispatched','completed','cancelled'];
     if(!allowed.includes(b.status)) return json({error:'Invalid status'},400);
     await env.DB.prepare('UPDATE orders SET status=? WHERE id=?').bind(b.status,b.id).run();
     return json({ok:true});
   }

   if(p==='/api/admin/offers'&&m==='POST'){
     const b=await read(req);
     const id=uuid();
     await env.DB.prepare('INSERT INTO offers(id,title,message,starts_at,ends_at,active) VALUES(?,?,?,?,?,1)')
       .bind(id,b.title,b.message,b.starts_at||null,b.ends_at||null).run();
     return json({id},201);
   }

   if(p==='/api/admin/inventory/csv'&&m==='POST'){
     const lines=(await req.text()).trim().split(/\r?\n/);
     let n=0;
     for(const line of lines.slice(1)){
       const [sku,q]=line.split(',');
       if(!sku||!/^\d+$/.test((q||'').trim())) continue;
       const c=await env.DB.prepare('SELECT id FROM combos WHERE sku=?').bind(sku.trim()).first();
       if(c){
         await env.DB.prepare('INSERT INTO inventory(combo_id,quantity) VALUES(?,?) ON CONFLICT(combo_id) DO UPDATE SET quantity=excluded.quantity').bind(c.id,+q.trim()).run();
         n++;
       }
     }
     return json({updated:n});
   }
 }

 return json({error:'Not found'},404);
}
