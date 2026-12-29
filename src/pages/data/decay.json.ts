import {bundle} from '../../lib/decay/results.mjs';
export function GET(){
  return new Response(JSON.stringify(bundle(),null,2)+'\n',{headers:{'Content-Type':'application/json; charset=utf-8'}});
}
