// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { recipeSteps, sentenceChunks, splitParagraph } from '@utils/recipeSteps';

function content(html: string) {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

function html(fragment: DocumentFragment) {
  const div = document.createElement('div');
  div.append(fragment.cloneNode(true));
  return div.innerHTML.trim();
}

function texts(chunks: [number, number][], text: string) {
  return chunks.map(([start, end]) => text.slice(start, end));
}

const CHECKLIST = '<ul class="contains-task-list"><li class="task-list-item"><input type="checkbox"> 1 cup flour</li></ul>';

afterEach(() => {
  document.body.replaceChildren();
});

describe('sentenceChunks', () => {
  it('keeps short text whole', () => {
    const text = 'Mix it. Bake it.';
    expect(texts(sentenceChunks(text), text)).toEqual(['Mix it. Bake it.']);
  });

  it('groups sentences up to the length limit', () => {
    const text = 'Slice the onion. Combine the oil and spices. Cut the chicken. Cook it.';
    expect(texts(sentenceChunks(text, 45), text)).toEqual([
      'Slice the onion. Combine the oil and spices.',
      'Cut the chicken. Cook it.',
    ]);
  });

  it('lets a sentence longer than the limit stand alone', () => {
    const text = 'Short. This sentence is much longer than the limit allows. End.';
    expect(texts(sentenceChunks(text, 20), text)).toEqual([
      'Short.',
      'This sentence is much longer than the limit allows.',
      'End.',
    ]);
  });

  it("doesn't break after abbreviations followed by lowercase words", () => {
    const text = 'Heat oil in a 4 qt. saucepan. Spread ½ c. cottage cheese.';
    expect(texts(sentenceChunks(text, 30), text)).toEqual([
      'Heat oil in a 4 qt. saucepan.',
      'Spread ½ c. cottage cheese.',
    ]);
  });

  it('breaks after closing quotes and brackets, and before opening ones', () => {
    const text = 'Blanch the zucchini. (I usually skip this.) Bake it "until golden." Then serve.';
    expect(texts(sentenceChunks(text, 10), text)).toEqual([
      'Blanch the zucchini.',
      '(I usually skip this.)',
      'Bake it "until golden."',
      'Then serve.',
    ]);
  });

  it('always breaks at line breaks, trimming the whitespace around them', () => {
    const text = 'Cook on low 8 hours.\n From Maren';
    expect(texts(sentenceChunks(text), text)).toEqual(['Cook on low 8 hours.', 'From Maren']);
  });

  it('handles double spaces between sentences', () => {
    const text = 'Melt butter.  Blend in flour.';
    expect(texts(sentenceChunks(text, 15), text)).toEqual(['Melt butter.', 'Blend in flour.']);
  });

  it('returns nothing for blank text', () => {
    expect(sentenceChunks('   ')).toEqual([]);
    expect(sentenceChunks('')).toEqual([]);
  });
});

describe('splitParagraph', () => {
  it('keeps inline markup, including markup cut across a step', () => {
    const root = content('<p>Mix <strong>well. Then bake</strong> for <em>20 minutes</em>.</p>');
    const parts = splitParagraph(root.querySelector('p')!, 10);
    expect(parts.map(html)).toEqual([
      '<p>Mix <strong>well.</strong></p>',
      '<p><strong>Then bake</strong> for <em>20 minutes</em>.</p>',
    ]);
  });

  it('breaks at <br>s and leaves them out', () => {
    const root = content('<p>Cook on low.<br>From Maren George</p>');
    expect(splitParagraph(root.querySelector('p')!).map(html)).toEqual([
      '<p>Cook on low.</p>',
      '<p>From Maren George</p>',
    ]);
  });

  it("doesn't change the page", () => {
    const root = content('<p>One. Two.</p>');
    const before = root.innerHTML;
    splitParagraph(root.querySelector('p')!, 3);
    expect(root.innerHTML).toBe(before);
  });
});

describe('recipeSteps', () => {
  it('makes each numbered list item a step', () => {
    const root = content(`${CHECKLIST}<ol><li>Preheat the oven.</li><li>Bake.</li></ol>`);
    const steps = recipeSteps(root);
    expect(steps.map((s) => html(s.content))).toEqual(['Preheat the oven.', 'Bake.']);
    expect(steps.every((s) => s.title === undefined && s.section === undefined)).toBe(true);
  });

  it('takes a bold lead-in as the title, with the colon inside or outside the bold', () => {
    const root = content(`<ol>
      <li><strong>Prep the pan:</strong> Line it with parchment.</li>
      <li><b>Bake</b>: Bake for 25 minutes.</li>
      <li><strong>Important</strong> don't skip this.</li>
    </ol>`);
    const steps = recipeSteps(root);
    expect(steps.map((s) => s.title)).toEqual(['Prep the pan', 'Bake', undefined]);
    expect(steps.map((s) => html(s.content))).toEqual([
      'Line it with parchment.',
      'Bake for 25 minutes.',
      "<strong>Important</strong> don't skip this.",
    ]);
  });

  it('keeps nested lists inside their step', () => {
    const root = content('<ol><li>Make the sauce:<ul><li>Butter</li></ul></li><li>Serve.</li></ol>');
    const steps = recipeSteps(root);
    expect(steps).toHaveLength(2);
    expect(html(steps[0].content)).toBe('Make the sauce:<ul><li>Butter</li></ul>');
  });

  it('names sections by their subheadings, and stops at the next top-level heading', () => {
    const root = content(`
      <h2>Ingredients</h2><h3>Crust</h3>${CHECKLIST}<h3>Filling</h3>${CHECKLIST}
      <h2>Instructions</h2>
      <h3>Make the crust</h3><ol><li>Heat the oven.</li></ol>
      <h3>Make the filling</h3><ol><li>Mix.</li><li>Bake.</li></ol>
      <h2>Flavor variations</h2>
      <h3>Nutella</h3><ol><li>Add Nutella.</li></ol>`);
    const steps = recipeSteps(root);
    expect(steps.map((s) => [s.section, html(s.content)])).toEqual([
      ['Make the crust', 'Heat the oven.'],
      ['Make the filling', 'Mix.'],
      ['Make the filling', 'Bake.'],
    ]);
  });

  it("doesn't name the section when there's only one", () => {
    const root = content(`<h1>Ingredients</h1>${CHECKLIST}<h2>Preparation</h2><ol><li>Mix.</li><li>Bake.</li></ol>`);
    expect(recipeSteps(root).map((s) => s.section)).toEqual([undefined, undefined]);
  });

  it('runs to the end when no heading above the lists outranks the ones after', () => {
    const root = content(`<h1>Ingredients</h1>${CHECKLIST}<h2>Crust</h2><ol><li>Press.</li></ol><h2>Filling</h2><ol><li>Pour.</li></ol>`);
    expect(recipeSteps(root).map((s) => s.section)).toEqual(['Crust', 'Filling']);
  });

  it('skips empty list items', () => {
    const root = content('<ol><li> </li><li>Bake.</li></ol>');
    expect(recipeSteps(root)).toHaveLength(1);
  });

  it('uses the paragraphs after the ingredients when there are no numbered lists', () => {
    const root = content(`<p>Chicken Fajitas</p>${CHECKLIST}
      <p>Slice onion and peppers. Combine the oil and spices.</p>
      <p>Serves 4.</p>`);
    const steps = recipeSteps(root);
    expect(steps.map((s) => html(s.content))).toEqual([
      '<p>Slice onion and peppers. Combine the oil and spices.</p>',
      '<p>Serves 4.</p>',
    ]);
  });

  it('splits long paragraphs, and names sections from headings among them', () => {
    const long = 'Mix the dry ingredients in a large bowl until they are well combined. '.repeat(3).trim();
    const root = content(`${CHECKLIST}<h2>Sauce</h2><p>Heat it.</p><h2>Batter</h2><p>${long}</p>`);
    const steps = recipeSteps(root);
    expect(steps.map((s) => s.section)).toEqual(['Sauce', 'Batter', 'Batter']);
  });

  it('has no steps without numbered lists or an ingredient checklist', () => {
    const root = content('<p>Shrimp Spaghetti Butter Garlic</p><p>Mix it all in a pan.</p>');
    expect(recipeSteps(root)).toEqual([]);
  });

  it('ignores numbered lists nested inside other lists', () => {
    const root = content(`${CHECKLIST}<ul><li>Note<ol><li>Not a step</li></ol></li></ul><p>Cook.</p>`);
    expect(recipeSteps(root).map((s) => html(s.content))).toEqual([
      '<ul><li>Note<ol><li>Not a step</li></ol></li></ul>',
      '<p>Cook.</p>',
    ]);
  });
});
