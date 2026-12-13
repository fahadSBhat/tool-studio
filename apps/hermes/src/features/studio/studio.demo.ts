import type { Answer, Plan, Question } from '@/types/studio';

const TITLE_WORDS = 6;
const CLAUSE_BREAK = /\s+(?:with|that|for|where|which)\s+|,/i;

export const SUGGESTIONS = [
  'A loan EMI calculator with amount, rate and tenure',
  'A weekly day planner with time blocks and breaks',
  'A content calendar board for the next four weeks',
  'A daily task checklist that resets every morning',
] as const;

export const buildDemoQuestions = (): Question[] => [
  {
    id: 'audience',
    question: 'Who will use this tool?',
    options: ['Just me', 'My team', 'Customers'],
  },
  {
    id: 'currency',
    question: 'Does it need a currency or a unit?',
    options: ['No', 'Currency', 'Hours and minutes'],
  },
];

const titleFrom = (prompt: string) => {
  const clause = prompt.trim().split(CLAUSE_BREAK)[0] ?? '';
  const words = clause.split(/\s+/).slice(0, TITLE_WORDS).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const buildDemoPlan = (prompt: string, answers: Answer[]): Plan => ({
  title: titleFrom(prompt),
  summary: prompt.trim(),
  features: [
    'Inputs with sensible limits for every value',
    'Live results that update as you type',
    'A clear summary of the key number',
  ],
  fields: ['Amount', 'Rate', 'Period'],
  layout: 'Form with a result panel',
  assumptions: answers.map((entry) => `${entry.question} ${entry.answer}`),
  outOfScope: [],
});
