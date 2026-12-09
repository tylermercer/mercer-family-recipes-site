import { defineMdastPlugin } from 'satteri';

/**
 * Turns `--` and `---` in prose into an em dash, as Astro's smartypants did before the site moved
 * to Sätteri: recipes typed in Google Docs use `--` for one. Code is a separate node type, so it's
 * untouched.
 */
export default function satteriEmDashes() {
  return defineMdastPlugin({
    name: 'em-dashes',
    text(node, ctx) {
      if (!node.value.includes('--')) return;
      ctx.setProperty(node, 'value', node.value.replace(/-{2,3}/g, '—'));
    },
  });
}
