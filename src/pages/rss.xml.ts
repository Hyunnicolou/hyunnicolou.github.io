import rss from '@astrojs/rss';
import {visibleNotes,notePath,siteTitle,siteSummary} from '../lib/posts';
import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({site}) => {
  const posts = (await visibleNotes()).filter(p=>!p.data.draft && p.data.date);
  return rss({
    title:siteTitle,
    description:siteSummary,
    site:site!,
    items:posts.map(p=>({title:p.data.title,description:p.data.description,link:notePath(p),pubDate:p.data.date!,categories:[p.data.topic]})),
    customData:'<language>en</language>'
  });
};
