import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RichTextRenderer, formatInlineRichText } from '../RichTextRenderer';

const renderMd = (content: string | null | undefined) => render(<RichTextRenderer content={content} />);

describe('RichTextRenderer', () => {
  it('renders nothing for empty content', () => {
    const { container: c1 } = renderMd(null);
    expect(c1).toBeEmptyDOMElement();
    const { container: c2 } = renderMd('');
    expect(c2).toBeEmptyDOMElement();
  });

  it('renders headings at the right levels', () => {
    renderMd('# H1\n## H2\n### H3\n#### H4');
    expect(screen.getByRole('heading', { level: 2, name: 'H1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'H2' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'H3' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 5, name: 'H4' })).toBeInTheDocument();
  });

  it('renders bullet and numbered list items, rules, quotes and paragraphs', () => {
    const { container } = renderMd('- one\n* two\n1. first\n---\n> quoted\nplain text');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(container.querySelector('hr')).not.toBeNull();
    expect(container.querySelector('blockquote')).toHaveTextContent('quoted');
    expect(screen.getByText('plain text').tagName).toBe('P');
  });

  it('renders inline bold, italic and code', () => {
    const { container } = renderMd('A **bold** and *italic* and `code` here');
    expect(container.querySelector('strong')).toHaveTextContent('bold');
    expect(container.querySelector('em')).toHaveTextContent('italic');
    expect(container.querySelector('code')).toHaveTextContent('code');
  });

  it('renders fenced code blocks with language label, preserving content verbatim', () => {
    const { container } = renderMd('```python\nprint("**not bold**")\n```');
    expect(screen.getByText('python')).toBeInTheDocument();
    const pre = container.querySelector('pre')!;
    expect(pre.textContent).toBe('print("**not bold**")');
    expect(pre.querySelector('strong')).toBeNull();
  });

  it('still renders an unterminated code block instead of dropping it', () => {
    const { container } = renderMd('intro\n```js\nconst a = 1;\nconst b = 2;');
    const pre = container.querySelector('pre');
    expect(pre).not.toBeNull();
    expect(pre!.textContent).toBe('const a = 1;\nconst b = 2;');
  });

  it('renders callouts and picks the type from the marker only', () => {
    renderMd('> [!NOTE] Note text mentioning a TIP and WARNING\n> [!TIP] Tip text\n> [!WARNING]');
    const note = screen.getByText('Note text mentioning a TIP and WARNING').parentElement!;
    expect(note.className).toContain('bg-blue-500/10');
    expect(screen.getByText('Tip text').parentElement!.className).toContain('bg-emerald-500/10');
    // empty callout gets default text
    expect(screen.getByText('Muhim eslatma')).toBeInTheDocument();
  });

  it('applies a custom className to the wrapper', () => {
    const { container } = render(<RichTextRenderer content="x" className="my-custom" />);
    expect(container.firstChild).toHaveClass('my-custom');
  });

  describe('XSS safety', () => {
    it('does not render <script> tags as live HTML', () => {
      const { container } = renderMd('<script>window.__xss = 1</script>\n# <script>alert(1)</script>');
      expect(container.querySelector('script')).toBeNull();
      expect(container.textContent).toContain('<script>window.__xss = 1</script>');
      expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
    });

    it('does not create elements with on* handlers', () => {
      const { container } = renderMd('<img src=x onerror="alert(1)">\n- <div onclick="alert(1)">x</div>\n**<b onmouseover=alert(1)>b</b>**');
      expect(container.querySelector('img')).toBeNull();
      expect(container.querySelector('[onerror],[onclick],[onmouseover]')).toBeNull();
      expect(container.textContent).toContain('onerror="alert(1)"');
    });

    it('does not create javascript: links', () => {
      const { container } = renderMd('[click](javascript:alert(1))\n<a href="javascript:alert(1)">x</a>');
      expect(container.querySelector('a')).toBeNull();
      expect(container.querySelector('[href^="javascript"]')).toBeNull();
    });

    it('keeps HTML inside code blocks as text', () => {
      const { container } = renderMd('```html\n<iframe src="javascript:alert(1)"></iframe>\n```');
      expect(container.querySelector('iframe')).toBeNull();
      expect(container.querySelector('pre')!.textContent).toContain('<iframe');
    });
  });
});

describe('formatInlineRichText', () => {
  it('returns plain strings untouched', () => {
    expect(formatInlineRichText('hello')).toEqual(['hello']);
  });

  it('does not render empty strong/code elements for bare markers', () => {
    const { container } = render(<p>{formatInlineRichText('** and `` and *')}</p>);
    expect(container.querySelector('strong')).toBeNull();
    expect(container.querySelector('code')).toBeNull();
    expect(container.textContent).toBe('** and `` and *');
  });
});

describe('RichTextRenderer list grouping', () => {
  it('wraps consecutive bullet items in a single <ul> and numbered items in an <ol>', () => {
    const { container } = render(
      <RichTextRenderer content={'- alpha\n- beta\nparagraph\n1. one\n2. two'} />
    );
    const uls = container.querySelectorAll('ul');
    const ols = container.querySelectorAll('ol');
    expect(uls).toHaveLength(1);
    expect(ols).toHaveLength(1);
    expect(uls[0].querySelectorAll('li')).toHaveLength(2);
    expect(ols[0].querySelectorAll('li')).toHaveLength(2);
    // No orphan <li> outside a list
    container.querySelectorAll('li').forEach((li) => {
      expect(['UL', 'OL']).toContain(li.parentElement?.tagName);
    });
  });
});
