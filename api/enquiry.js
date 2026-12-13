import { db, config } from '../lib/db.js';
export const access = 'public';
export const methods = ['GET','POST'];
export default async function(req,res){
 res.setHeader('Cache-Control','no-store');
 const [flag,business,privacyEmail,retention]=await Promise.all(['enquiries_enabled','business_identity','privacy_email','retention_notice'].map(k=>config.get(k)));
 const enabled=flag===true&&typeof business==='string'&&business.trim().length>0&&typeof privacyEmail==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(privacyEmail)&&typeof retention==='string'&&retention.trim().length>0;
 if(req.method==='GET')return res.json(enabled?{enabled:true,business,privacyEmail,retention}:{enabled:false});
 if(!enabled)return res.status(503).json({error:'Live enquiries are not enabled.'});
 if(typeof req.rawBody==='string'&&req.rawBody.length>16000)return res.status(413).json({error:'Request is too large.'});
 if(!String(req.headers['content-type']||'').toLowerCase().includes('application/json'))return res.status(415).json({error:'JSON required.'});
 const b=req.body;
 if(!b||typeof b!=='object'||Array.isArray(b))return res.status(400).json({error:'Invalid request.'});
 if(b.website)return res.status(400).json({error:'Invalid submission.'});
 const fields={name:100,email:200,company:150,service:20,budget:50,timeline:50,brief:3000};
 const v={};
 for(const [k,max] of Object.entries(fields)){if(b[k]!==undefined&&typeof b[k]!=='string')return res.status(400).json({error:'Invalid field: '+k});v[k]=(b[k]||'').trim();if(v[k].length>max)return res.status(400).json({error:'Field too long: '+k});}
 if(!v.name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)||v.brief.length<20||!['software','ai','fintech','other'].includes(v.service)||b.consent!==true)return res.status(400).json({error:'Please provide your name, valid email, service, brief and consent.'});
 v.email=v.email.toLowerCase();
 const params=[v.name,v.email,v.company,v.service,v.budget,v.timeline,v.brief,true];
 const {rows}=await db.query("INSERT INTO studio_enquiries (name,email,company,service,budget,timeline,brief,consent) SELECT $1,$2,$3,$4,$5,$6,$7,$8 WHERE (SELECT count(*) FROM studio_enquiries WHERE email=$2 AND created_at > now()-interval '1 hour') < 3 AND (SELECT count(*) FROM studio_enquiries WHERE created_at > now()-interval '1 hour') < 100 RETURNING reference",params);
 if(!rows.length)return res.status(429).json({error:'Too many enquiries. Please try again later.'});
 return res.status(201).json({reference:rows[0].reference});
}