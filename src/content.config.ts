import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      year: z.number(),
      order: z.number(),
      repo_url: z.string(),
      live_url: z.string(),
      stack: z.array(z.string()),
      aliases: z.array(z.string()).default([]),
      diagram: z.string().optional(),
      image: image().optional(),
    }),
});

export const collections = { projects };
