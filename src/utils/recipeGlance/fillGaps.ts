/**
 * Stage 2 of building a recipe's glance graph (design-docs/2026-12-10-recipe-glance-tables.md §7):
 * Claude answers the multiple-choice gaps the rules left. Structured outputs limit every answer to
 * the gap's own options (or "none", for can't tell), so it can't add an ingredient, a step, a time
 * or a temperature: the graph's shape still comes from the rules.
 *
 * Answers are cached in `assets-cache/recipe-glance/` by everything that could change them, so a
 * recipe is asked once, and again only when its doc, its draft or the prompt changes. Without
 * `ANTHROPIC_API_KEY`, cached answers are still used and anything else goes unanswered.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessage, MessageCreateParamsNonStreaming } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { generateCacheKey } from '../../../lib/cache/generateCacheKey';
import { getFileSystemStringCache } from '../../../lib/cache/StringCache';
import type { GapFiller, GapFillInput } from './buildGlance';
import type { Gap } from './parseRecipe';

/** Bump when the prompt or the answer format changes, so cached answers are asked again. */
export const PROMPT_VERSION = 1;
export const MODEL = 'claude-sonnet-5-5';
export const EFFORT = 'medium';
/** At most this many requests at a time. */
const CONCURRENCY = 4;

const SYSTEM_PROMPT = `You help turn family recipes into tabular recipe diagrams. A program has already read the recipe and built most of the diagram: the ingredients, the steps, and which ingredients and earlier results each step uses. It left a few questions it couldn't settle, and you answer them.

Each question is multiple choice. Answer every question with one of its option ids, using only what the recipe's text says or clearly implies. When the text doesn't settle it, answer "none": a wrong answer draws a wrong diagram, and "none" just means no diagram for this recipe.

The kinds of question:
- which-output: a step refers to an earlier result ("the mixture", "the chicken mixture"). Which earlier step's result does it mean?
- ambiguous-ingredient: a step names something that could be more than one listed ingredient. Which one does it use?
- where-used: no step names this ingredient. Which step does it go into? Choose the step where the recipe adds it, even if only by implication ("chop the veggies" uses the vegetables); answer "none" if the recipe never uses it.

For each answer, give a short reason ("because") quoting the words in the recipe that settle it.`;

export type CreateMessage = (params: MessageCreateParamsNonStreaming) => Promise<BetaMessage>;

export interface GapFillerOptions {
  /** Defaults to `ANTHROPIC_API_KEY`. Without one, only cached answers are used. */
  apiKey?: string;
  /** Where cached answers go; defaults to `./assets-cache`. */
  cacheDir?: string;
  /** Sends the request: for tests. Defaults to the SDK. */
  createMessage?: CreateMessage;
  /** Where warnings go; defaults to the console. */
  warn?: (message: string) => void;
}

interface CachedAnswers {
  answers: Record<string, string>;
  because: Record<string, string>;
}

/** A gap filler that answers from the cache, and asks Claude when it has a key. */
export function createGapFiller(options: GapFillerOptions = {}): GapFiller {
  const apiKey = options.apiKey ?? process.env.ANTHROPIC_API_KEY;
  const warn = options.warn ?? ((message: string) => console.warn(message));
  const cache = getFileSystemStringCache('recipe-glance', options.cacheDir ?? './assets-cache', 'json');
  let createMessage = options.createMessage;
  if (!createMessage && apiKey) {
    const client = new Anthropic({ apiKey });
    createMessage = (params) => client.beta.messages.create(params);
  }
  const limit = limiter(CONCURRENCY);

  return async (input) => {
    const key = await gapCacheKey(input);
    if (await cache.has(key)) {
      try {
        return (JSON.parse(await cache.get(key)) as CachedAnswers).answers;
      } catch {
        warn(`Cached glance answers for "${input.title}" are unreadable; asking again.`);
      }
    }
    if (!createMessage) return undefined;
    const send = createMessage;
    try {
      const result = await limit(() => askForAnswers(send, input));
      if (!result) {
        warn(`Couldn't fill the glance gaps for "${input.title}".`);
        return undefined;
      }
      await cache.set(key, JSON.stringify(result));
      return result.answers;
    } catch (error) {
      warn(`Filling the glance gaps for "${input.title}" failed: ${error instanceof Error ? error.message : error}`);
      return undefined;
    }
  };
}

/** The cache key: everything that could change the answers. */
export function gapCacheKey(input: GapFillInput): Promise<string> {
  const { draft } = input;
  return generateCacheKey({
    promptVersion: PROMPT_VERSION,
    model: MODEL,
    effort: EFFORT,
    recipeText: input.recipeText,
    ingredients: draft.doc.ingredients.map((ingredient) => [ingredient.id, ingredient.text]),
    steps: draft.doc.steps.map((step) => [step.id, step.instruction]),
    gaps: draft.gaps,
  });
}

/** The answer format: for each gap, one of its option ids or "none", with a reason. */
export function answerSchema(gaps: Gap[]): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      answers: {
        type: 'object',
        properties: Object.fromEntries(
          gaps.map((gap) => [
            gap.id,
            {
              type: 'object',
              properties: {
                because: { type: 'string' },
                choice: { type: 'string', enum: [...gap.options.map((option) => option.id), 'none'] },
              },
              required: ['because', 'choice'],
              additionalProperties: false,
            },
          ]),
        ),
        required: gaps.map((gap) => gap.id),
        additionalProperties: false,
      },
    },
    required: ['answers'],
    additionalProperties: false,
  };
}

/** The question, as the user turn: the recipe, the program's steps, then each gap. */
export function gapPrompt(input: GapFillInput): string {
  const { draft } = input;
  const ingredients = draft.doc.ingredients.map((ingredient) => `- ${ingredient.id}: ${ingredient.text}`).join('\n');
  const steps = draft.doc.steps
    .map((step, index) => `${index + 1}. ${step.id}${step.kind === 'setup' ? ' (setup)' : ''}: ${step.instruction}`)
    .join('\n');
  const questions = draft.gaps
    .map((gap) => {
      const subject =
        gap.kind === 'where-used'
          ? `Which step uses the ingredient ${gap.ingredientId} (${draft.doc.ingredients.find((i) => i.id === gap.ingredientId)?.text})?`
          : gap.kind === 'which-output'
            ? `In step ${gap.stepId}, which earlier result is "${gap.phrase}"?`
            : `In step ${gap.stepId}, which ingredient is "${gap.phrase}"?`;
      const options = gap.options.map((option) => `  - ${option.id}: ${option.description}`).join('\n');
      return `${gap.id} (${gap.kind}): ${subject}\n${options}\n  - none: the recipe doesn't say`;
    })
    .join('\n\n');
  return `<recipe title="${input.title}">\n${input.recipeText}\n</recipe>\n\n<ingredients>\n${ingredients}\n</ingredients>\n\n<steps>\n${steps}\n</steps>\n\n<questions>\n${questions}\n</questions>`;
}

async function askForAnswers(createMessage: CreateMessage, input: GapFillInput): Promise<CachedAnswers | undefined> {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    // A rare refusal on recipe text is retried on a fallback model in the same call.
    fallbacks: 'default',
    output_config: { effort: EFFORT, format: { type: 'json_schema', schema: answerSchema(input.draft.gaps) } },
    system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: gapPrompt(input) }],
  });
  if (response.stop_reason !== 'end_turn') return undefined;
  const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
  return parseAnswers(text, input.draft.gaps);
}

/** Reads the model's answers, keeping only ones that are among their gap's options. */
export function parseAnswers(text: string, gaps: Gap[]): CachedAnswers | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const raw = (parsed as { answers?: Record<string, { choice?: unknown; because?: unknown }> }).answers;
  if (!raw || typeof raw !== 'object') return undefined;
  const answers: Record<string, string> = {};
  const because: Record<string, string> = {};
  for (const gap of gaps) {
    const entry = raw[gap.id];
    const choice = typeof entry?.choice === 'string' ? entry.choice : 'none';
    answers[gap.id] = gap.options.some((option) => option.id === choice) ? choice : 'none';
    if (typeof entry?.because === 'string') because[gap.id] = entry.because;
  }
  return { answers, because };
}

/** Runs at most `max` of the given tasks at once. */
function limiter(max: number) {
  let running = 0;
  const queue: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running >= max) await new Promise<void>((resolve) => queue.push(resolve));
    running++;
    try {
      return await task();
    } finally {
      running--;
      queue.shift()?.();
    }
  };
}
