import type {APIRoute} from 'astro';
import {fp8} from '../../lib/fp8';

export const GET:APIRoute=()=>new Response(JSON.stringify(fp8,null,2)+'\n',{
  headers:{'Content-Type':'application/json; charset=utf-8'}
});
