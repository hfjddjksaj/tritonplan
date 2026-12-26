// @vitest-environment node
// (It only reads files, and under jsdom import.meta.url is no file: URL.)
// The privacy policy exists twice, PRIVACY.md and the page at /privacy.html, and the two must say the same.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const markdown = read('../../PRIVACY.md');
const page = read('../public/privacy.html');

const ENTITIES: Record<string, string> = {
  '&mdash;': '—', '&rsquo;': '’', '&ldquo;': '“', '&rdquo;': '”', '&hellip;': '…', '&lt;': '<', '&gt;': '>', '&amp;': '&',
};

/** The words in their order. Each file has a title of its own, so that is left out. */
const words = (text: string) => text.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').split(/\s+/).filter(Boolean);

function markdownWords(): string[] {
  return words(
    markdown
      .replace(/^# .*$/m, '')
      .replace(/^(---|\|[-| ]+\|)\s*$/gm, '')
      .replace(/^(#{2,} |- |> )/gm, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<https:\/\/([^>]*)>/g, '$1')
      // Emphasis and code marks stand against their words; a table's bars stand between them.
      .replace(/\*|`/g, '')
      .replace(/^\||\|$| \| /gm, ' ')
      // The one place where each names itself differently.
      .replace('in this file in', 'in PRIVACY.md in'),
  );
}

function pageWords(): string[] {
  const main = /<main>([\s\S]*)<\/main>/.exec(page)![1]!;
  return words(
    main
      .replace(/<h1>.*<\/h1>/, '')
      .replace(/<\/?(p|div|ul|li|h2|h3|table|thead|tbody|tr|th|td)\b[^>]*>/g, ' ')
      .replace(/<[^>]*>/g, '')
      .replace(/&\w+;/g, (entity) => ENTITIES[entity] ?? entity),
  );
}

const linksIn = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1]!);

describe('the privacy policy', () => {
  it('has the same words in the same order in PRIVACY.md and on the page', () => {
    expect(pageWords()).toEqual(markdownWords());
  });

  it('links to the same places in both', () => {
    expect(linksIn(page, /<a [^>]*href="([^"]*)"/g)).toEqual(linksIn(markdown, /(?:\]\(|<)(https:[^)>]*)/g));
  });

  it('has the same date in both', () => {
    const date = /Effective date: (\d{4}-\d\d-\d\d)/;
    expect(date.exec(page)?.[1]).toBeDefined();
    expect(date.exec(page)![1]).toBe(date.exec(markdown)?.[1]);
  });

  it("says what Anthropic does with a file, with Anthropic's own two pages", () => {
    for (const article of ['7996866-how-long-do-you-store-my-organization-s-data', '7996868-is-my-data-used-for-model-training']) {
      const url = `https://privacy.claude.com/en/articles/${article}`;
      expect(page).toContain(`href="${url}"`);
      expect(markdown).toContain(`](${url})`);
    }
  });

  // The upload form's "How we handle files" points there.
  it('has the place for the gallery on the page', () => {
    expect(page).toContain('<h2 id="gallery">The Syllabus Gallery</h2>');
  });
});
