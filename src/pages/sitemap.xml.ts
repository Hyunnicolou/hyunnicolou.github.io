import {visibleNotes,notePath} from '../lib/posts';
import type { APIRoute } from 'astro';
export const GET: APIRoute = async ({site})=>{
  const paths = ['/', '/research/', '/duplex/', '/fp8/', '/rsi/', '/voice-agents/', '/decay/', '/about/', '/privacy/', '/factor-lab/', '/rsi/lab/', '/fp8/lab/', '/duplex/lab/', '/voice-agents/lab/', ...(await visibleNotes()).filter(p=>!p.data.draft).map(notePath)];
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(p=>'<url><loc>'+new URL(p,site).href+'</loc></url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml'}});
};
