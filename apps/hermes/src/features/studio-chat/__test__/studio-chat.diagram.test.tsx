import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanDiagram } from '../studio-chat.diagram';
import { diagramMarkdown, svgDataUrl } from '../studio-chat.utility';

const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  parse: vi.fn(),
  render: vi.fn(),
}));
vi.mock('mermaid', () => ({ default: mermaid }));

const source = 'flowchart TD\n  A["Enter"] --> B["Result"]';

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mermaid.parse.mockResolvedValue(true);
  mermaid.render.mockResolvedValue({ svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' });
});

describe('PlanDiagram', () => {
  it('draws the diagram as an image with strict settings', async () => {
    render(<PlanDiagram source={source} />);

    const image = await screen.findByRole('img');
    expect(image.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
    expect(mermaid.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ securityLevel: 'strict', startOnLoad: false }),
    );
    expect(mermaid.parse).toHaveBeenCalledWith(source);
  });

  it('shows the Markdown source for copying', async () => {
    render(<PlanDiagram source={source} />);
    await screen.findByRole('img');

    expect(document.body.textContent).toContain('```mermaid');
    expect(document.body.textContent).toContain('A["Enter"] --> B["Result"]');
  });

  it('falls back to the source when Mermaid cannot draw it', async () => {
    mermaid.parse.mockRejectedValue(new Error('Parse error'));
    render(<PlanDiagram source={source} />);

    await waitFor(() => expect(screen.getByText(/could not be drawn/i)).toBeTruthy());
    expect(screen.queryByRole('img')).toBeNull();
    expect(document.body.textContent).toContain('```mermaid');
  });
});

describe('diagram helpers', () => {
  it('wraps the source in a mermaid Markdown fence', () => {
    expect(diagramMarkdown(`  ${source}  `)).toBe(`\`\`\`mermaid\n${source}\n\`\`\``);
  });

  it('turns svg into a data URL that can be used as an image', () => {
    const url = svgDataUrl('<svg a="b"></svg>');
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(decodeURIComponent(url.split(',')[1]!)).toBe('<svg a="b"></svg>');
  });
});
