import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const notes = defineCollection({
  loader: glob({ base: './src/notes', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    author: z.string().default('Jiaqi Guo'),
    topic: z.enum(['Speech','Inference','Vision','Evaluation','Agents','Forecasting','RSI','Quant Research']),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(true),
    date: z.coerce.date().optional(),
    featured: z.boolean().default(false),
    cover: z.string().optional(),
    dataFigure: z.enum(['voxtral','duplex','control','citations','speechlab','pairedEcho','rsi','duplexNote','fp8Note','agentNote','researchSystem','decayNote']).optional(),
    order: z.number().default(100)
  }).refine(d => d.draft || d.date, { message: 'Add a publication date before setting draft to false.' })
});
export const collections = { notes };
