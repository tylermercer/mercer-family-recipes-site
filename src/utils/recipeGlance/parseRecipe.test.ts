// @vitest-environment jsdom
// Made-up recipes that copy the family recipes' wording without copying any recipe: this repo is
// public, so the real ones never go in tests.
import { describe, it, expect } from 'vitest';
import { applyAnswers, labelFor, parseRecipe, type GlanceDraft } from './parseRecipe';
import { checkGlance } from './buildGlance';

function recipe(ingredients: string[], steps: string): GlanceDraft {
  const root = document.createElement('div');
  root.innerHTML =
    '<h2>Ingredients</h2><ul class="contains-task-list">' +
    ingredients.map((text) => `<li class="task-list-item"><input type="checkbox" disabled> ${text}</li>`).join('') +
    `</ul>${steps}`;
  return parseRecipe(root, 'Test recipe');
}

/** Each step as "label: what it uses", with ingredients by their text and results by step number. */
function summary(draft: GlanceDraft): string[] {
  const { steps, ingredients } = draft.doc;
  const owner = (outputId: string) => steps.findIndex((step) => step.id === draft.outputOwners[outputId]) + 1;
  return steps.map((step) => {
    const uses = step.uses.map(({ source, portion }) =>
      source.kind === 'ingredient'
        ? ingredients.find((i) => i.id === source.ingredientId)!.text.replace(/^[\d½¼¾/. ]+(?:cups?|tbsp\.?|tsp\.?|lb\.?|oz\.?)?\s*/, '') + (portion ? ` [${portion}]` : '')
        : `#${owner(source.outputId)}`,
    );
    const after = step.after?.length ? ` (after ${step.after.map((id) => `#${steps.findIndex((s) => s.id === id) + 1}`).join(', ')})` : '';
    return `${step.kind === 'setup' ? 'setup ' : ''}${step.label}: ${uses.join(' + ')}${after}`;
  });
}

describe('parseRecipe', () => {
  it('chains steps that each use the last result', () => {
    const draft = recipe(
      ['1 tbsp. oil', '1 onion, chopped', '2 cups broth', '1 cup rice'],
      '<ol><li>Heat oil in a pot.</li><li>Add onion and cook until soft, about 5 minutes.</li><li>Stir in broth and rice.</li><li>Simmer 20 minutes.</li></ol>',
    );
    expect(summary(draft)).toEqual(['heat: oil', 'add: onion, chopped + #1', 'stir in: broth + rice + #2', 'simmer: #3']);
    expect(draft.gaps).toEqual([]);
    expect(draft.doc.steps[1].duration).toEqual({ raw: '5 minutes', minMinutes: 5, maxMinutes: 5 });
    expect(draft.doc.steps[1].doneness).toBe('soft');
    expect(draft.doc.steps[3].attention).toBe('passive');
    expect(checkGlance(draft.doc)).toEqual([]);
  });

  it('starts a branch at "In a small bowl" and merges it into a named result', () => {
    const draft = recipe(
      ['2 cups cooked chicken', '1 cup celery', '½ cup mayonnaise', '1 tbsp. mustard'],
      '<p>In a bowl, combine the first two ingredients.  In a small bowl, combine mayonnaise and mustard.  Stir into chicken mixture.  Cover and refrigerate.</p>',
    );
    expect(summary(draft)).toEqual([
      'combine: cooked chicken + celery',
      'combine: mayonnaise + mustard',
      'stir: #1 + #2',
      'cover: #3',
    ]);
    expect(checkGlance(draft.doc)).toEqual([]);
  });

  it('merges "the dry ingredients" into the wet', () => {
    const draft = recipe(
      ['2 cups flour', '1 tsp. baking soda', '2 eggs', '1 cup milk'],
      '<ol><li>In a large bowl, whisk flour and baking soda.</li><li>In another bowl, beat eggs and milk.</li><li>Add the wet ingredients to the dry ingredients.</li></ol>',
    );
    expect(summary(draft)).toEqual(['whisk: flour + baking soda', 'beat: eggs + milk', 'add: #1 + #2']);
  });

  it('uses everything left for "mix all together"', () => {
    const draft = recipe(
      ['1 lb. sausage', '6 eggs', '2 cups milk', '1 cup cheese'],
      '<p>Mix all together.  Bake for 35 minutes at 350º.</p>',
    );
    expect(summary(draft)).toEqual(['mix: sausage + eggs + milk + cheese', 'bake: #1']);
    expect(draft.doc.steps[1].temperature).toEqual({ raw: '350º', value: 350, unit: 'F' });
  });

  it('makes preheating and pan prep setup steps that the bake waits for', () => {
    const draft = recipe(
      ['1 cup flour', '1 cup sugar'],
      '<ol><li>Preheat oven to 350°F. Grease an 8x8 pan.</li><li>Mix flour and sugar.</li><li>Pour into the pan and bake 30 minutes.</li></ol>',
    );
    expect(summary(draft)).toEqual(['setup preheat: ', 'setup grease: ', 'mix: flour + sugar', 'pour: #3 (after #1, #2)']);
  });

  it('gives a divided ingredient a use per portion', () => {
    const draft = recipe(
      ['1 cup sugar, divided', '½ cup butter', '2 cups flour'],
      '<ol><li>Cream butter with 3/4 cup of the sugar.</li><li>Mix in the flour.</li><li>Roll balls in the remaining sugar.</li></ol>',
    );
    expect(summary(draft)).toEqual([
      'cream: butter + sugar, divided [3/4 cup]',
      'mix in: flour + #1',
      'roll: sugar, divided [remaining] + #2',
    ]);
  });

  it('asks which ingredient a shared name means, and uses all of them for a plural', () => {
    const asked = recipe(['1 tsp. garlic salt', '1 tsp. seasoning salt', '1 lb. beef'], '<p>Brown the beef. Add salt.</p>');
    expect(asked.gaps).toMatchObject([{ kind: 'ambiguous-ingredient', phrase: 'salt', options: [{ id: 'i1' }, { id: 'i2' }] }]);

    const plural = recipe(['1 tsp. garlic salt', '1 tsp. seasoning salt', '1 lb. beef'], '<p>Brown the beef. Season with salts.</p>');
    expect(plural.gaps).toEqual([]);
    expect(summary(plural)[1]).toBe('season: garlic salt + seasoning salt + #1');
  });

  it('prefers the ingredient whose whole name it is', () => {
    const draft = recipe(['1 onion', '1 green onion', '1 lb. beef'], '<p>Brown beef with onion. Top with green onion.</p>');
    expect(summary(draft)).toEqual(['brown: beef + onion', 'top: green onion + #1']);
  });

  it('asks where an ingredient no step names goes', () => {
    const draft = recipe(['1 lb. pasta', '1 jar sauce', 'Parmesan'], '<ol><li>Boil pasta.</li><li>Toss with sauce.</li></ol>');
    expect(draft.gaps).toMatchObject([{ kind: 'where-used', ingredientId: 'i3' }]);
    const steps = draft.doc.steps.map((step) => step.id);
    expect(draft.gaps[0].options.map((option) => option.id)).toEqual(steps);
    const answered = applyAnswers(draft, { [draft.gaps[0].id]: steps[1] });
    expect(answered.ok).toBe(true);
    if (answered.ok) expect(checkGlance(answered.doc)).toEqual([]);
    expect(applyAnswers(draft, { [draft.gaps[0].id]: 'none' }).ok).toBe(false);
    expect(applyAnswers(draft, { [draft.gaps[0].id]: 'not-an-option' }).ok).toBe(false);
  });

  it('drops notes and folds commentary and "Mix well." into their step', () => {
    const draft = recipe(
      ['1 cup oats', '1 cup milk'],
      '<ol><li>Combine oats and milk. Mix well. This will look runny at first.</li><li>Refrigerate overnight.</li></ol><p>Serves 4. 210 calories per serving.</p>',
    );
    expect(summary(draft)).toEqual(['combine: oats + milk', 'refrigerate: #1']);
    expect(draft.doc.steps[0].instruction).toBe('Combine oats and milk. Mix well. This will look runny at first.');
    expect(draft.doc.steps[1]).toMatchObject({ kind: 'wait', duration: { raw: 'overnight' } });
  });

  it('folds commentary that names an ingredient already used into its step', () => {
    const draft = recipe(
      ['1 cup oats', '¼ cup peanut butter'],
      '<ol><li>Mix oats and peanut butter.</li><li>Bake 20 minutes. At this point the peanut butter will bubble.</li></ol>',
    );
    expect(summary(draft)).toEqual(['mix: oats + peanut butter', 'bake: #1']);
  });

  it('doesn’t count a name after "until" as a use', () => {
    const draft = recipe(['1 lb. beef', '2 potatoes'], '<p>Brown the beef. Bake until the potatoes are soft.</p>');
    expect(draft.gaps).toMatchObject([{ kind: 'where-used', ingredientId: 'i2' }]);
  });

  it('asks nothing of a recipe without steps', () => {
    expect(recipe(['1 cup flour'], '').gaps).toEqual([]);
  });
});

describe('labelFor', () => {
  it.each([
    ['Whisk the eggs.', 'whisk'],
    ['In a large bowl, combine the flour and salt.', 'combine'],
    ['Stir in the cheese until melted.', 'stir in'],
    ['Once thickened, remove from heat.', 'remove'],
    ['Gently fold the berries into the batter.', 'fold'],
    ['Sauté the onions.', 'sauté'],
    ['Quickly zest the lemon.', 'quickly'],
    ['Now add the dry ingredients (oats, almond meal, salt).', 'add'],
    ['Meanwhile, boil the pasta.', 'boil'],
  ])('%s → %s', (text, label) => {
    expect(labelFor(text)).toBe(label);
  });
});
