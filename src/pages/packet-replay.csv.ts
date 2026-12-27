import type { APIRoute } from 'astro';
import data from '../data/packet-replay.json';

export const GET: APIRoute = () => {
  const lines = ['arrival_ms,policy,trace,first_run_end_ms,last_old_end_ms,old_duration_ms'];
  for (const r of data) {
    lines.push([r.arrival_ms,r.policy,r.trace,r.first_run_end_ms,r.last_old_end_ms,r.old_duration_ms].join(','));
  }
  return new Response(lines.join('\n')+'\n',{headers:{'Content-Type':'text/csv; charset=utf-8'}});
};
