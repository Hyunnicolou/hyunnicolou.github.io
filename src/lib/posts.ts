import { getCollection, type CollectionEntry } from 'astro:content';
export type Note = CollectionEntry<'notes'>;
export const demo = import.meta.env.MODE === 'demo' || import.meta.env.DEV;
export const humanDate = (date?:Date) => date?.toLocaleDateString('en-GB', {
  timeZone: 'UTC', day:'numeric', month:'short', year:'numeric'
}) || '';
export const minutes = (post:Note) => Math.max(1, Math.ceil((post.body?.trim().split(/\s+/).length ?? 1) / 210));
export const notePath = (post:Note) => '/notes/' + post.id + '/';
export async function visibleNotes(){
  const entries = await getCollection('notes');
  return entries.filter(n=>demo || !n.data.draft)
    .sort((a,b)=>(b.data.date?.getTime() ?? 0) - (a.data.date?.getTime() ?? 0)
      || a.data.order - b.data.order || a.id.localeCompare(b.id));
}
export const siteTitle = 'Geo’s Research Notes';
export const siteSummary = 'Jiaqi Guo’s research and engineering portfolio. Full-duplex speech, voice agent reliability, FP8 audio inference and model evaluation, with code and experiments.';
