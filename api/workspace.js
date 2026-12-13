import {db} from '../lib/db.js';
export const access='user';
export const methods=['GET','POST'];
export default async function(req,res){
 res.setHeader('Cache-Control','no-store');
 const email=String(req.user.email||'').toLowerCase();
 if(!email)return res.status(403).json({error:'Email identity required'});
 if(req.method==='GET'){
 const [p,f]=await Promise.all([db.query('SELECT id,title,service,status,summary,milestones,preview_url,next_action,updated_at FROM studio_projects WHERE client_email=$1 AND active=true ORDER BY updated_at DESC LIMIT 100',[email]),db.query('SELECT f.id,f.project_id,f.kind,f.message,f.created_at FROM studio_feedback f JOIN studio_projects p ON p.id=f.project_id WHERE p.client_email=$1 AND f.author_email=$1 AND p.active=true ORDER BY f.created_at DESC LIMIT 200',[email])]);
 return res.json({projects:p.rows,feedback:f.rows,email});
 }
 const b=req.body||{},id=String(b.project_id||''),message=typeof b.message==='string'?b.message.trim():'';
 if(!/^[1-9]\d{0,18}$/.test(id)||!['Feedback','Review approved','Changes requested','Question'].includes(b.kind)||!message||message.length>3000)return res.status(400).json({error:'Choose a project and enter a message of 1–3000 characters'});
 const r=await db.query("INSERT INTO studio_feedback (project_id,author_email,kind,message) SELECT id,$1,$2,$3 FROM studio_projects WHERE id=$4 AND client_email=$1 AND active=true AND (SELECT count(*) FROM studio_feedback WHERE author_email=$1 AND created_at>now()-interval '1 hour')<30 RETURNING id",[email,b.kind,message,id]);
 return r.rows.length?res.status(201).json({ok:true}):res.status(404).json({error:'Project unavailable or feedback limit reached'});
}