/**
 * Splits a rendered recipe into the steps shown one at a time in step-by-step mode
 * (StepByStep.astro). Runs in the browser on the recipe's content, so the steps carry whatever the
 * page has done to it, like the cooking timers' duration buttons.
 *
 * Recipes come from Google Docs written many ways, so this goes by what's there:
 * - Numbered lists are the steps, one per item. They run from the first numbered list to the next
 *   heading at or above the level of the heading over it, so "Flavor variations" after the
 *   instructions isn't treated as more steps. Subheadings in between ("Make the crust") name the
 *   steps under them, when there's more than one.
 * - A list item that starts with a bold "Name:" gets that name as its title.
 * - Without numbered lists, the paragraphs after the ingredient checklist are the steps. A long
 *   paragraph is broken between sentences into steps of about MAX_STEP_LENGTH characters.
 */

export interface RecipeStep {
  /** The heading the step falls under, when the steps have more than one. */
  section?: string;
  /** The step's name, from a bold lead-in like "Bake:". */
  title?: string;
  /** The step's content: copies of the recipe's own nodes, inline markup included. */
  content: DocumentFragment;
}

/** About how long a step split from a paragraph gets, in characters. */
export const MAX_STEP_LENGTH = 200;

const HEADING = 'h1, h2, h3, h4, h5, h6';

// DOM constants by value rather than from the global `Node`, so this also runs at build time on a
// server-side DOM (recipeGlance/parseRecipe.ts), where there are no browser globals.
const ELEMENT_NODE = 1;
const TEXT_NODE = 3;
const DOCUMENT_POSITION_FOLLOWING = 4;

function headingLevel(element: Element): number {
  return Number(element.tagName.slice(1));
}

function precedes(a: Node, b: Node): boolean {
  return Boolean(a.compareDocumentPosition(b) & DOCUMENT_POSITION_FOLLOWING);
}

function cleanText(text: string | null): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

/** All the recipe's steps, in order. Empty if it has none to show. */
export function recipeSteps(root: Element): RecipeStep[] {
  const lists = [...root.querySelectorAll('ol')].filter((ol) => !ol.parentElement?.closest('li, ol, ul'));
  const steps = lists.length ? stepsFromLists(root, lists) : stepsFromParagraphs(root);
  // Only name sections when there's more than one; a lone "Instructions" says nothing.
  if (new Set(steps.map((step) => step.section)).size < 2) {
    for (const step of steps) delete step.section;
  }
  return steps;
}

function stepsFromLists(root: Element, lists: HTMLOListElement[]): RecipeStep[] {
  const first = lists[0];
  const headings = [...root.querySelectorAll(HEADING)];
  const before = headings.filter((heading) => precedes(heading, first));
  // The steps' own section ends at the next heading as high as the highest one above them.
  const levels = (before.length ? before : headings).map(headingLevel);
  const boundaryLevel = levels.length ? Math.min(...levels) : 0;
  const end = headings.find((heading) => precedes(first, heading) && headingLevel(heading) <= boundaryLevel);

  const steps: RecipeStep[] = [];
  for (const ol of lists) {
    if (end && precedes(end, ol)) break;
    // The nearest heading above the list names it, if it's a subheading within the steps.
    const heading = headings.filter((h) => precedes(h, ol)).at(-1);
    const section = heading && headingLevel(heading) > boundaryLevel
      ? cleanText(heading.textContent) || undefined
      : undefined;
    for (const li of ol.children) {
      if (li.tagName !== 'LI') continue;
      const step = stepFromItem(li);
      if (step) steps.push({ ...step, section });
    }
  }
  return steps;
}

/** A list item's content, with a leading bold "Name:" taken out as its title. */
function stepFromItem(li: Element): Omit<RecipeStep, 'section'> | null {
  const doc = li.ownerDocument;
  const copy = li.cloneNode(true) as Element;
  let title: string | undefined;

  const lead = [...copy.childNodes].find((node) => !(node.nodeType === TEXT_NODE && !node.textContent?.trim()));
  if (lead?.nodeType === ELEMENT_NODE && /^(strong|b)$/i.test((lead as Element).tagName)) {
    const text = cleanText(lead.textContent);
    const next = lead.nextSibling;
    if (text.endsWith(':')) {
      title = text.slice(0, -1).trim();
      lead.remove();
    } else if (next?.nodeType === TEXT_NODE && /^\s*:/.test(next.textContent ?? '')) {
      title = text;
      next.textContent = next.textContent!.replace(/^\s*:/, '');
      lead.remove();
    }
  }
  // Drop the whitespace left where the title was.
  const firstText = copy.firstChild;
  if (title && firstText?.nodeType === TEXT_NODE) firstText.textContent = firstText.textContent!.trimStart();

  if (!cleanText(copy.textContent) && !copy.querySelector('img')) return null;
  const content = doc.createDocumentFragment();
  content.append(...copy.childNodes);
  return { title: title || undefined, content };
}

function stepsFromParagraphs(root: Element): RecipeStep[] {
  const blocks = [...root.children];
  const checklists = blocks.filter((block) => block.matches('.contains-task-list'));
  // Without an ingredient checklist there's no telling ingredients from steps.
  if (!checklists.length) return [];
  const after = blocks.slice(blocks.indexOf(checklists.at(-1)!) + 1);

  const steps: RecipeStep[] = [];
  let section: string | undefined;
  for (const block of after) {
    if (block.matches(HEADING)) {
      section = cleanText(block.textContent) || undefined;
    } else if (block.matches('p')) {
      for (const content of splitParagraph(block)) steps.push({ section, content });
    } else if (block.matches('ul, blockquote') && cleanText(block.textContent)) {
      const content = block.ownerDocument.createDocumentFragment();
      content.append(block.cloneNode(true));
      steps.push({ section, content });
    }
  }
  return steps;
}

/**
 * Where to break text into steps: [start, end) ranges, whitespace trimmed, that each hold whole
 * sentences, about maxLength characters at most. A sentence longer than that stands alone. Line
 * breaks always end a step.
 */
export function sentenceChunks(text: string, maxLength = MAX_STEP_LENGTH): [number, number][] {
  // Sentences end at . ! or ? (and any closing quote or bracket) before a capital, digit-free so
  // "4 qt. saucepan" and "½ c. cheese" stay whole; and at line breaks.
  const sentences: [number, number][] = [];
  const boundary = /[.!?]["'”’)\]]*(?=\s+["'“‘(]?[A-Z])|\n/g;
  let start = 0;
  for (let match = boundary.exec(text); match; match = boundary.exec(text)) {
    const end = match[0] === '\n' ? match.index : match.index + match[0].length;
    sentences.push([start, end]);
    start = match.index + match[0].length;
  }
  sentences.push([start, text.length]);

  const trimmed = sentences
    .map(([s, e]): [number, number] => {
      while (s < e && /\s/.test(text[s])) s++;
      while (e > s && /\s/.test(text[e - 1])) e--;
      return [s, e];
    })
    .filter(([s, e]) => e > s);

  const chunks: [number, number][] = [];
  for (const [s, e] of trimmed) {
    const last = chunks.at(-1);
    const joinable = last && !text.slice(last[1], s).includes('\n') && e - last[0] <= maxLength;
    if (joinable) last[1] = e;
    else chunks.push([s, e]);
  }
  return chunks;
}

/** A paragraph's content in step-sized pieces, keeping its inline markup. */
export function splitParagraph(paragraph: Element, maxLength = MAX_STEP_LENGTH): DocumentFragment[] {
  const doc = paragraph.ownerDocument;
  const view = doc.defaultView!;
  // The paragraph's text, with each <br> as a line break, and where each piece of it came from.
  const pieces: { node: Node; start: number; length: number }[] = [];
  let text = '';
  const walker = doc.createTreeWalker(paragraph, view.NodeFilter.SHOW_TEXT | view.NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === TEXT_NODE) {
      pieces.push({ node, start: text.length, length: node.textContent!.length });
      text += node.textContent;
    } else if ((node as Element).tagName === 'BR') {
      pieces.push({ node, start: text.length, length: 1 });
      text += '\n';
    }
  }

  const range = doc.createRange();
  function place(offset: number, edge: 'start' | 'end') {
    const piece = pieces.find((p) => (edge === 'start' ? offset < p.start + p.length : offset <= p.start + p.length) && offset >= p.start)!;
    if (piece.node.nodeType === TEXT_NODE) {
      if (edge === 'start') range.setStart(piece.node, offset - piece.start);
      else range.setEnd(piece.node, offset - piece.start);
    } else if (edge === 'start') {
      range.setStartAfter(piece.node);
    } else {
      range.setEndBefore(piece.node);
    }
  }

  return sentenceChunks(text, maxLength).map(([start, end]) => {
    range.selectNodeContents(paragraph);
    place(start, 'start');
    place(end, 'end');
    const content = doc.createDocumentFragment();
    const p = doc.createElement('p');
    p.append(range.cloneContents());
    content.append(p);
    return content;
  });
}
