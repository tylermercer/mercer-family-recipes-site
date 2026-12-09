// @vitest-environment node
// (Sätteri's buffers don't work across jsdom's realm.)
import { markdownToHtml } from 'satteri';
import { describe, expect, it } from 'vitest';
import { markdownOptions } from './markdownOptions';

function render(markdown: string) {
  const { html } = markdownToHtml(markdown, markdownOptions);
  return html.trim();
}

describe('the site\'s Markdown', () => {
  it('turns both -- and --- into an em dash', () => {
    expect(render('one---two, almond--optional')).toBe('<p>one—two, almond—optional</p>');
  });

  it('curls quotes and joins ellipses', () => {
    expect(render('"Wait..." she said, \'twice\'')).toBe('<p>“Wait…” she said, ‘twice’</p>');
  });

  it('leaves code and thematic breaks alone', () => {
    expect(render('`a -- b`\n\n---\n\n```\nx --flag\n```')).toBe(
      '<p><code>a -- b</code></p>\n<hr>\n<pre><code>x --flag\n</code></pre>',
    );
  });

  it('supports GitHub-flavored Markdown', () => {
    expect(render('~~gone~~')).toBe('<p><del>gone</del></p>');
    expect(render('| a |\n| - |\n| b |')).toContain('<table>');
  });
});
