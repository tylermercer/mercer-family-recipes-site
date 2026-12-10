import { describe, it, expect } from 'vitest';
import { ingredientKeys, singular } from './ingredientKeys';

describe('ingredientKeys', () => {
  it.each([
    ['1 tbsp. olive oil', ['olive oil', 'oil']],
    ['1 med. Red onion, finely chopped', ['red onion', 'onion']],
    ['1 med. Green bell pepper, finely chopped', ['green bell pepper', 'bell pepper', 'pepper']],
    ['½ cup chopped carrot', ['carrot']],
    ['3 garlic cloves, minced', ['garlic clove', 'garlic']],
    ['3 cloves minced garlic', ['garlic']],
    ['2 tbsp. minced, peeled fresh ginger', ['ginger']],
    ['1 tbsp. curry powder', ['curry powder', 'curry']],
    ['1 (14 oz.) can diced tomatoes, drained', ['tomato']],
    ['4 cups chicken or vegetable broth', ['vegetable broth', 'chicken broth', 'broth']],
    ['1 (5 oz.) bag baby spinach leaves, torn into pieces', ['baby spinach leaf', 'baby spinach', 'spinach leaf', 'spinach']],
    ['Coarsely ground black pepper', ['ground black pepper', 'black pepper', 'pepper']],
    ['2 overripe bananas (mashed)', ['banana']],
    ['2 Tablespoons honey (or maple syrup)', ['honey']],
    ['1 potato per person', ['potato']],
    ['Salt and Pepper', ['pepper', 'salt']],
    ['1 cup shredded mozzarella cheese', ['mozzarella cheese', 'mozzarella', 'cheese']],
    ['8 oz cream cheese', ['cream cheese', 'cheese']],
    ['1 cup finely shredded Gruyère', ['gruyère']],
    ['zest of 1 lemon', ['zest of 1 lemon', 'lemon']],
    ['pinch red pepper flakes', ['red pepper flake', 'pepper flake']],
    ['1 c. chopped pecans', ['pecan']],
    ['6 oz. bittersweet chocolate chips or chocolate chopped into even pieces', [
      'bittersweet chocolate chip', 'bittersweet chocolate', 'chocolate chip', 'chocolate',
    ]],
  ])('%s → %j', (line, keys) => {
    expect(ingredientKeys(line).keys).toEqual(keys);
  });

  it('adds family shorthand', () => {
    expect(ingredientKeys('1 lb. hamburger').keys).toEqual(['ground beef', 'hamburger', 'beef', 'meat']);
  });

  it('finds notes', () => {
    expect(ingredientKeys('(optional) splash of vanilla').notes).toEqual(['optional']);
    expect(ingredientKeys('1 cup (200 g) granulated sugar, divided').notes).toEqual(['divided']);
    expect(ingredientKeys('kosher salt, to taste').notes).toEqual(['to taste']);
  });

  it('finds the name after an amount range', () => {
    expect(ingredientKeys('2–4 teaspoons sweetener: honey or syrup').keys).toEqual(['sweetener']);
  });
});

describe('singular', () => {
  it.each([
    ['tomatoes', 'tomato'],
    ['berries', 'berry'],
    ['leaves', 'leaf'],
    ['eggs', 'egg'],
    ['peaches', 'peach'],
    ['molasses', 'molasses'],
    ['oats', 'oat'],
  ])('%s → %s', (word, expected) => {
    expect(singular(word)).toBe(expected);
  });
});
