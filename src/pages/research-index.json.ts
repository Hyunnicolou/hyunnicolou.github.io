import {study,pages,base,plan,repo,colabURL} from '../lib/decay/index.mjs';
import type {APIRoute} from 'astro';
import {visibleNotes,notePath,siteTitle,minutes} from '../lib/posts';
import {chapters} from '../lib/duplex.mjs';
import {parts} from '../lib/rsi';
import {projects} from '../lib/public-projects';
import {chapters as agents} from '../lib/voice-agents';
import {chapters as fp8} from '../lib/fp8';

// Reuse the visible archive and the editorial sequences. Do not export
// arbitrary frontmatter, Markdown bodies, local filenames or draft entries.
export const GET:APIRoute=async ({site})=>{
  const absolute=(path:string)=>new URL(path,site).href;
  const topics=[
    {id:'duplex',title:'Full-duplex speech',chapters},
    {id:'rsi',title:'Recursive self-improvement',chapters:parts},
    {id:'fp8',title:'FP8 audio inference',chapters:fp8},
    {id:'voice-agents',title:'Voice agent reliability',chapters:agents}
  ] as const;
  const notes=(await visibleNotes()).filter(n=>!n.data.draft&&n.data.date);
  const index={
    version:1,title:siteTitle,home:absolute('/'),research:absolute('/research/'),
    about:absolute('/about/'),rss:absolute('/rss.xml'),
    series:[...topics.map(({id,title,chapters})=>({
      id,title,url:absolute('/'+id+'/'),brief:absolute('/'+id+'-research-brief.pdf'),
      tables:absolute('/data/'+id+'.json'),notes:chapters.map(c=>c.id),
      ...(id==='rsi' ? {latestStudy:{article:absolute('/notes/rsi-generations/'),results:absolute('/data/rsi/generations.json'),
        brief:absolute('/rsi-generations.pdf'),ledger:absolute('/data/rsi/generations.csv'),
        counts:absolute('/data/rsi/generation-counts.json'),script:absolute('/data/rsi/replay_generations.py'),
        methods:absolute('/data/rsi/generation-methods.md'),reproduction:absolute('/rsi/#generation-checks')}} : {}),
      repository:projects[id].source,release:projects[id].release,results:projects[id].results,
      reproduction:projects[id].reproduction,protocol:projects[id].protocol,
      version:projects[id].version,sourceZip:projects[id].zip
    })),{
      id:'decay',kind:'journal',title:study,url:absolute('/decay/'),brief:absolute('/decay-research-brief.pdf'),
      tables:absolute('/data/decay.json'),notes:pages.map(c=>c.id),repository:repo,
      results:absolute('/data/decay.json'),reproduction:absolute('/decay/#evidence'),protocol:plan,
      notebook:absolute(base+'colab.json'),colab:colabURL
    }],
    notes:notes.map(n=>{
      const d=n.data;
      const series=topics.find(s=>s.chapters.some(c=>c.id===n.id));
      return {
        slug:n.id,title:d.title,summary:d.description,author:d.author,
        date:d.date!.toISOString().slice(0,10),url:absolute(notePath(n)),topic:d.topic,
        tags:d.tags,minutes:minutes(n),featured:d.featured,series:series?.id??(pages.some(p=>p.id===n.id)?'decay':null)
      };
    })
  };
  return new Response(JSON.stringify(index,null,2)+'\n',{headers:{'Content-Type':'application/json; charset=utf-8'}});
};
