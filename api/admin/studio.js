import {db} from '../../lib/db.js';
export const access='admin';
export const methods=['GET','POST'];
const statuses=['Discovery','Design','Development','Review','Delivered','On hold'];
const stages=['New','Contacted','Discovery','Proposal','Won','Closed'];
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export default async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method==='GET'){
 const [p,f,l]=await Promise.all([db.query('SELECT * FROM studio_projects ORDER BY updated_at DESC LIMIT 200'),db.query('SELECT f.*,p.title FROM studio_feedback f JOIN studio_projects p ON p.id=f.project_id ORDER BY f.created_at DESC LIMIT 200'),db.query('SELECT reference,name,email,company,service,budget,timeline,brief,stage,created_at FROM studio_enquiries ORDER BY created_at DESC LIMIT 200')]);
 return res.json({projects:p.rows,feedback:f.rows,leads:l.rows});
 }
 const b=req.body||{};
 if(b.action==='lead'){
 if(!stages.includes(b.stage)||typeof b.reference!=='string')return res.status(400).json({error:'Invalid lead update'});
 const r=await db.query('UPDATE studio_enquiries SET stage=$1 WHERE reference=$2 RETURNING reference',[b.stage,b.reference]);
 return r.rows.length?res.json({ok:true}):res.status(404).json({error:'Lead not found'});
 }
 if(b.action==='invite'){
 const email=clean(b.email,200).toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Invalid email'});
 const p=await db.query('SELECT id FROM studio_projects WHERE client_email=$1 AND active=true LIMIT 1',[email]);
 if(!p.rows.length)return res.status(400).json({error:'Create an active project for this client first'});
 await db.query('INSERT INTO invited_users (email) VALUES ($1) ON CONFLICT DO NOTHING',[email]);
 return res.json({ok:true});
 }
 if(!['create','update'].includes(b.action))return res.status(400).json({error:'Invalid action'});
 const title=clean(b.title,120),email=clean(b.email,200).toLowerCase(),service=clean(b.service,30),status=clean(b.status,30),summary=clean(b.summary,4000),next=clean(b.next_action,500),url=clean(b.preview_url,1000);
 if(!title||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['Software','AI & automation','Fintech','Consulting'].includes(service)||!statuses.includes(status))return res.status(400).json({error:'Title, email, service and status are required'});
 if(url){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)throw Error()}catch(e){return res.status(400).json({error:'Review URL must be a valid HTTPS link'})}}
 if(!Array.isArray(b.milestones)||b.milestones.length>20||b.milestones.some(m=>!m||typeof m.title!=='string'||!m.title.trim()||m.title.length>120||typeof m.done!=='boolean'))return res.status(400).json({error:'Invalid milestones'});
 const ms=JSON.stringify(b.milestones.map(m=>({title:m.title.trim(),done:m.done})));
 const args=[email,title,service,status,summary,ms,url,next,b.active!==false];
 let r;
 if(b.action==='create')r=await db.query('INSERT INTO studio_projects (client_email,title,service,status,summary,milestones,preview_url,next_action,active) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9) RETURNING id',args);
 else{const id=String(b.id||'');if(!/^[1-9]\d{0,18}$/.test(id))return res.status(400).json({error:'Invalid project'});r=await db.query('UPDATE studio_projects SET title=$2,service=$3,status=$4,summary=$5,milestones=$6::jsonb,preview_url=$7,next_action=$8,active=$9,updated_at=now() WHERE id=$10 AND client_email=$1 RETURNING id',[...args,id]);}
 return r.rows.length?res.status(b.action==='create'?201:200).json({ok:true,id:r.rows[0].id}):res.status(404).json({error:'Project not found or client email cannot be changed; create a separate project for a new client'});
}