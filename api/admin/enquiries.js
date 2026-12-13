import { db } from '../../lib/db.js';
export const access = 'admin';
export const methods = ['GET'];
export default async function(req,res){
res.setHeader('Cache-Control','no-store');
const {rows}=await db.query('SELECT reference,name,email,company,service,budget,timeline,brief,created_at FROM studio_enquiries ORDER BY created_at DESC LIMIT 100');
return res.json({enquiries:rows});
}