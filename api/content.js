import {db} from '../lib/db.js';
export const access='public';
export const methods=['GET'];
export default async function(req,res){
 const slug=req.query?.slug;
 if(slug){if(typeof slug!=='string'||!/^[a-z0-9-]{1,100}$/.test(slug))return res.status(400).json({error:'Invalid slug'});const {rows}=await db.query('SELECT slug,kind,category,title,excerpt,body,updated_at FROM studio_content WHERE published=true AND slug=$1',[slug]);return rows.length?res.json({item:rows[0]}):res.status(404).json({error:'Not found'});}
 const {rows}=await db.query('SELECT slug,kind,category,title,excerpt,updated_at FROM studio_content WHERE published=true ORDER BY updated_at DESC LIMIT 100');return res.json({items:rows});
}