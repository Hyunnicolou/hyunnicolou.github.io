import type {APIRoute} from 'astro';
import {duplexTables} from '../../lib/duplex.mjs';

export const GET: APIRoute=()=>new Response(JSON.stringify(duplexTables(),null,2)+'\n',{
  headers:{'Content-Type':'application/json; charset=utf-8'}
});
