import {db} from '../../lib/db.js';
export const access='admin';
export const methods=['GET','POST'];
export default async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method==='GET'){const {rows}=await db.query('SELECT * FROM studio_content ORDER BY updated_at DESC LIMIT 100');return res.json({items:rows});}
 const b=req.body||{};const fields={slug:100,kind:20,category:20,title:160,excerpt:400,body:20000};const v={};for(const [k,max] of Object.entries(fields)){if(typeof b[k]!=='string'||!b[k].trim()||b[k].length>max)return res.status(400).json({error:'Invalid '+k});v[k]=b[k].trim();}
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.slug)||!['article','case-study'].includes(v.kind)||!['Software','AI','Fintech','Studio'].includes(v.category)||typeof b.published!=='boolean')return res.status(400).json({error:'Invalid content settings'});
 if(b.published&&!b.confirm)return res.status(400).json({error:'Confirm publication rights and factual accuracy'});
 const args=[v.slug,v.kind,v.category,v.title,v.excerpt,v.body,b.published];
 let r;
 if(b.id){if(!/^[1-9]\d{0,18}$/.test(String(b.id)))return res.status(400).json({error:'Invalid ID'});r=await db.query('UPDATE studio_content SET slug=$1,kind=$2,category=$3,title=$4,excerpt=$5,body=$6,published=$7,updated_at=now() WHERE id=$8 AND NOT EXISTS (SELECT 1 FROM studio_content WHERE slug=$1 AND id<>$8) RETURNING id',[...args,String(b.id)]);}
 else r=await db.query('INSERT INTO studio_content (slug,kind,category,title,excerpt,body,published) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (slug) DO NOTHING RETURNING id',args);
 return r.rows.length?res.json({ok:true,id:r.rows[0].id}):res.status(409).json({error:'Slug already exists or item not found'});
}