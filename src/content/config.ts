import { defineCollection, z } from 'astro:content';

const blog = defineCollection({
  type: 'content',
  schema: ({ image }) =>
    z
      .object({
        title: z.string(),
        description: z.string(),
        date: z.coerce.date(),
        category: z.enum(['AI safety', 'Cybersecurity']),
        tags: z.array(z.string()).optional(),
        draft: z.boolean().default(false),
        // The share card for social previews.
        cover: image().optional(),
        coverAlt: z.string().optional(),
        // A wide drawing above the title: light line work on a transparent background.
        banner: image().optional(),
        bannerAlt: z.string().optional(),
      })
      .refine((post) => !post.cover || post.coverAlt, {
        message: 'coverAlt is required when cover is set',
        path: ['coverAlt'],
      })
      .refine((post) => !post.banner || post.bannerAlt, {
        message: 'bannerAlt is required when banner is set',
        path: ['bannerAlt'],
      }),
});

export const collections = { blog };
