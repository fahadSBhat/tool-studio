import { describe, expect, it } from 'vitest';
import { cleanDiagram, planSchema } from '../agent.schemas';

const good = 'flowchart TD\n  A["Enter weight"] --> B["See BMI"]\n  B --> C["Save result"]';

describe('cleanDiagram', () => {
  it('keeps a plain flowchart', () => {
    expect(cleanDiagram(good)).toBe(good);
    expect(cleanDiagram('flowchart LR\n A --> B')).toContain('flowchart LR');
    expect(cleanDiagram('graph TD\n A --> B')).toContain('graph TD');
  });

  it('removes markdown fences the model may add', () => {
    expect(cleanDiagram('```mermaid\n' + good + '\n```')).toBe(good);
  });

  it.each([
    ['not a flowchart', 'sequenceDiagram\n A->>B: hi'],
    ['empty', '   '],
    ['an init directive', '%%{init: {"securityLevel":"loose"}}%%\nflowchart TD\n A --> B'],
    ['a click handler', 'flowchart TD\n A --> B\n click A call alert()'],
    ['a javascript link', 'flowchart TD\n A["x"] --> B\n click A "javascript:alert(1)"'],
    ['html in a label', 'flowchart TD\n A["<img src=x onerror=alert(1)>"] --> B'],
    ['a link', 'flowchart TD\n A["see https://evil.example"] --> B'],
    ['styling lines', 'flowchart TD\n A --> B\n style A fill:red'],
    ['too many lines', 'flowchart TD\n' + Array.from({ length: 30 }, () => ' A --> B').join('\n')],
  ])('drops %s', (_name, source) => {
    expect(cleanDiagram(source)).toBe('');
  });

  it('does not drop a label that merely contains the word style', () => {
    const text = 'flowchart TD\n A["Pick a style"] --> B["Preview"]';
    expect(cleanDiagram(text)).toBe(text);
  });
});

describe('plan schema diagram', () => {
  const base = { title: 'T', summary: 'S' };

  it('defaults to empty and cleans what the model sends', () => {
    expect(planSchema.parse(base).diagram).toBe('');
    expect(planSchema.parse({ ...base, diagram: good }).diagram).toBe(good);
    expect(planSchema.parse({ ...base, diagram: 'flowchart TD\n click A call x()' }).diagram).toBe(
      '',
    );
  });
});
