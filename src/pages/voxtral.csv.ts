import type { APIRoute } from 'astro';
import data from '../data/voxtral.json';
import links from '../data/links.json';

export const GET:APIRoute = () => {
  const lines = ['concurrent_requests,kv_dtype,run_1_req_per_s,run_2_req_per_s,run_3_req_per_s,mean_req_per_s,source'];
  for (const n of data.concurrency) for(const kind of ['bf16','fp8'] as const) {
    const group = data.voxtral[kind] as Record<string,{runs:number[],mean:number}>;
    const point = group[String(n)];
    lines.push([n,kind,...point.runs.map(v=>v.toFixed(2)),point.mean.toFixed(2),links.dataset].join(','));
  }
  return new Response(lines.join('\n')+'\n',{headers:{'Content-Type':'text/csv; charset=utf-8'}});
};
