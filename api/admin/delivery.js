import {db} from '../../lib/db.js';
export const access='admin';export const methods=['GET','POST'];
const kinds={'Document':['Draft','Shared','Final'],'Proposal':['Draft','Shared','Accepted','Changes requested','Withdrawn'],'Task':['To do','In progress','Done'],'Release':['Planned','Review','Released'],'Invoice':['Draft','Issued','Part paid','Paid','Cancelled'],'Support':['Open','In progress','Resolved'],'Message':['Sent']};
const validId=x=>/^[1-9]\d{0,18}$/.test(String(x||''));
export default async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method==='GET'){const [p,r]=await Promise.all([db.query('SELECT id,title,client_email,active FROM studio_projects ORDER BY updated_at DESC LIMIT 200'),db.query('SELECT d.*,p.title AS project_title FROM studio_delivery d JOIN studio_projects p ON p.id=d.project_id ORDER BY d.updated_at DESC LIMIT 500')]);return res.json({projects:p.rows,records:r.rows});}
 const b=req.body||{};if(!validId(b.project_id)||!Object.hasOwn(kinds,b.kind)||!kinds[b.kind].includes(b.state)||typeof b.title!=='string'||!b.title.trim()||b.title.length>160||typeof b.body!=='string'||b.body.length>12000||typeof b.response!=='string'||b.response.length>3000||typeof b.client_visible!=='boolean')return res.status(400).json({error:'Invalid record. Check title, category, state and field lengths.'});
 const args=[String(b.project_id),b.kind,b.title.trim(),b.body,b.state,b.client_visible,b.response];let r;
 if(b.id){if(!validId(b.id))return res.status(400).json({error:'Invalid record ID'});r=await db.query('UPDATE studio_delivery SET title=$3,body=$4,state=$5,client_visible=$6,response=$7,updated_at=now() WHERE id=$8 AND project_id=$1 AND kind=$2 RETURNING id',[...args,String(b.id)]);}
 else r=await db.query('INSERT INTO studio_delivery (project_id,kind,title,body,state,client_visible,response) SELECT id,$2,$3,$4,$5,$6,$7 FROM studio_projects WHERE id=$1 RETURNING id',args);
 return r.rows.length?res.json({ok:true,id:r.rows[0].id}):res.status(404).json({error:'Project or record not found'});
}