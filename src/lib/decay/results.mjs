import { readFileSync } from 'node:fs';
import { base, plan, study, pages } from './index.mjs';

const summaries = ['channels','agent','paths','panel','exposure','margins','stress','prior'];
export function evidence(selection=summaries) {
  return Object.fromEntries(selection.map(k=>[k,JSON.parse(readFileSync('public'+base+k+'.json','utf8'))]));
}
export function bundle() {
  return {title:study,version:1,plan,chapters:pages.map(p=>p.id),
    units:'Proportions and simple monthly returns are decimals. Triples give estimate, 2.5th and 97.5th percentiles. See the methods for resampling units.',
    source:'https://hyunnicolou.github.io/decay/#evidence',...evidence()};
}
export function forUI(keys) {
  const use = {mechanisms:['channels'], replay:['agent','stress'],paths:['paths'],ranks:['panel'],alpha:['panel','exposure']};
  return evidence([...new Set(keys.flatMap(k=>use[k]))]);
}
