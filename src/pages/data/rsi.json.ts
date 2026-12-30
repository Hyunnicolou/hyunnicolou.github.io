import {originalParts,readTable} from '../../lib/rsi';
import type {APIRoute} from 'astro';
export const GET: APIRoute=()=>{
  const tables=Object.fromEntries(originalParts.map(p=>[p.key,readTable(p.id)]));
  return new Response(JSON.stringify(tables,null,2)+'\n',{headers:{'Content-Type':'application/json; charset=utf-8'}});
};
