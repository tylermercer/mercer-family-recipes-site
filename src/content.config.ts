import { defineCollection, reference } from 'astro:content';
import { z } from "astro/zod";
import { googleDriveLoader } from './loaders/googleDriveLoader';
import { CONTRIBUTORS } from '@utils/contributors';
import { isFeatureEnabled } from './featureFlags';
import { GLANCE_SOURCES, recipeDocumentSchema } from '@utils/recipeGlance/schema';

const recipes = defineCollection({
  loader: googleDriveLoader({
    folderId: process.env.GOOGLE_DRIVE_FOLDER_ID,
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    privateKey: process.env.GOOGLE_PRIVATE_KEY,
    buildGlances: isFeatureEnabled('recipe-glance'),
  }),
  schema: z.object({
    title: z.string(),
    lastModified: z.date(),
    driveUrl: z.string().optional(),
    /** Who contributed the recipe, based on the Drive folder it's in. */
    contributor: z.enum(CONTRIBUTORS),
    /** Normalized tags from non-contributor folders and hashtags in the body. */
    tags: z.array(z.string()).default([]),
    /** Recipes linked from this recipe's body, in order of first appearance. */
    relatedRecipes: z.array(reference('recipes')).default([]),
    /** The recipe as a Recipe Glance graph, for the "Recipe at a glance" table; absent when it couldn't be built. */
    glance: recipeDocumentSchema.optional(),
    /** How `glance` was built: by the rules alone, with an LLM filling gaps, or from a hand-written override. */
    glanceSource: z.enum(GLANCE_SOURCES).optional(),
  }),
});

export const collections = {
  recipes,
};
