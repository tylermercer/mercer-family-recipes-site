// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { answerSchema, createGapFiller, gapCacheKey, gapPrompt, parseAnswers, MODEL, type CreateMessage } from './fillGaps';
import type { GapFillInput } from './buildGlance';
import type { GlanceDraft } from './parseRecipe';

const draft: GlanceDraft = {
  doc: {
    version: 'rgf/0-draft',
    meta: { title: 'Pasta' },
    ingredients: [
      { id: 'i1', text: '1 lb. pasta' },
      { id: 'i2', text: 'Parmesan' },
    ],
    steps: [
      { id: 's1', kind: 'transform', instruction: 'Boil pasta.', label: 'boil', uses: [], outputs: [{ id: 'o2' }] },
      { id: 's3', kind: 'transform', instruction: 'Top with cheese.', label: 'top', uses: [] },
    ],
  },
  gaps: [
    {
      id: 'g4',
      kind: 'where-used',
      ingredientId: 'i2',
      options: [
        { id: 's1', description: 'step 1 (Boil pasta.)' },
        { id: 's3', description: 'step 2 (Top with cheese.)' },
      ],
    },
  ],
  trace: [],
  outputOwners: { o2: 's1' },
};
const input: GapFillInput = { title: 'Pasta', recipeText: '1 lb. pasta\nParmesan\nBoil pasta.\nTop with cheese.', draft };

function reply(text: string, stop_reason: BetaMessage['stop_reason'] = 'end_turn'): BetaMessage {
  return { content: [{ type: 'text', text }], stop_reason } as unknown as BetaMessage;
}

describe('answerSchema', () => {
  it('limits each answer to its gap’s options or none', () => {
    const schema = answerSchema(draft.gaps) as {
      properties: { answers: { required: string[]; properties: Record<string, { properties: { choice: { enum: string[] } } }> } };
    };
    expect(schema.properties.answers.required).toEqual(['g4']);
    expect(schema.properties.answers.properties.g4.properties.choice.enum).toEqual(['s1', 's3', 'none']);
  });
});

describe('gapPrompt', () => {
  it('includes the recipe, the steps and each question with its options', () => {
    const prompt = gapPrompt(input);
    expect(prompt).toContain('<recipe title="Pasta">\n1 lb. pasta');
    expect(prompt).toContain('2. s3: Top with cheese.');
    expect(prompt).toContain('g4 (where-used): Which step uses the ingredient i2 (Parmesan)?');
    expect(prompt).toContain('  - s3: step 2 (Top with cheese.)\n  - none: the recipe doesn\'t say');
  });
});

describe('parseAnswers', () => {
  it('keeps answers that are options and turns others into none', () => {
    expect(parseAnswers('{"answers":{"g4":{"choice":"s3","because":"top with cheese"}}}', draft.gaps)).toEqual({
      answers: { g4: 's3' },
      because: { g4: 'top with cheese' },
    });
    expect(parseAnswers('{"answers":{"g4":{"choice":"s9","because":""}}}', draft.gaps)?.answers).toEqual({ g4: 'none' });
    expect(parseAnswers('not json', draft.gaps)).toBeUndefined();
  });
});

describe('createGapFiller', () => {
  let cacheDir: string;
  beforeEach(() => {
    cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'glance-cache-'));
  });
  afterEach(() => {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  });

  it('asks once, then answers from the cache', async () => {
    const createMessage = vi.fn<CreateMessage>().mockResolvedValue(reply('{"answers":{"g4":{"choice":"s3","because":"x"}}}'));
    const fill = createGapFiller({ cacheDir, createMessage, warn: () => {} });
    expect(await fill(input)).toEqual({ g4: 's3' });
    expect(await fill(input)).toEqual({ g4: 's3' });
    expect(createMessage).toHaveBeenCalledTimes(1);

    const params = createMessage.mock.calls[0][0];
    expect(params.model).toBe(MODEL);
    expect(params.fallbacks).toBe('default');
    expect(params.output_config?.format?.type).toBe('json_schema');

    // Without a key or a way to send, the cache still answers.
    expect(await createGapFiller({ cacheDir, apiKey: '', warn: () => {} })(input)).toEqual({ g4: 's3' });
  });

  it('gives no answers without a key and nothing cached', async () => {
    expect(await createGapFiller({ cacheDir, apiKey: '', warn: () => {} })(input)).toBeUndefined();
  });

  it('gives no answers, and caches nothing, on a refusal or an error', async () => {
    const warn = vi.fn();
    const refused = createGapFiller({ cacheDir, createMessage: async () => reply('', 'refusal'), warn });
    expect(await refused(input)).toBeUndefined();
    const failing = createGapFiller({ cacheDir, createMessage: async () => { throw new Error('overloaded'); }, warn });
    expect(await failing(input)).toBeUndefined();
    expect(warn).toHaveBeenCalledWith('Filling the glance gaps for "Pasta" failed: overloaded');
    expect(fs.readdirSync(cacheDir)).toEqual([]);
  });

  it('asks again when the recipe changes', async () => {
    const changed = { ...input, recipeText: input.recipeText + '\nServe hot.' };
    expect(await gapCacheKey(changed)).not.toBe(await gapCacheKey(input));
  });
});
