import type { StoreConfig, ToolSpec } from './spec.ts';

interface Template {
  id: string;
  keywords: string[];
  spec: ToolSpec;
}

const store = (collection: string, label: string): StoreConfig => ({
  mode: 'manual',
  collection,
  label,
  save: ['inputs', 'outputs'],
  extra: [{ key: 'note', type: 'text', label: 'Note', default: '', maxLength: 120 }],
});

export const TEMPLATES: Template[] = [
  {
    id: 'loan-emi',
    keywords: ['loan', 'emi', 'mortgage', 'installment', 'instalment'],
    spec: {
      v: 1,
      title: 'Loan EMI calculator',
      tagline: 'Monthly payment for a fixed-rate loan',
      category: 'finance',
      tags: ['loan', 'emi'],
      layout: 'form-result',
      fields: [
        {
          key: 'amount',
          type: 'number',
          label: 'Loan amount',
          default: 250000,
          min: 1000,
          max: 100000000,
          step: 1000,
          format: 'currency',
          currency: 'USD',
        },
        {
          key: 'rate',
          type: 'range',
          label: 'Interest rate',
          default: 8.5,
          min: 0,
          max: 40,
          step: 0.1,
          unit: '% per year',
        },
        {
          key: 'months',
          type: 'number',
          label: 'Tenure',
          default: 36,
          min: 1,
          max: 480,
          unit: 'months',
        },
      ],
      compute: [
        { key: 'r', expr: 'rate / 1200' },
        {
          key: 'emi',
          expr: 'iif(r == 0, amount / months, amount * r / (1 - pow(1 + r, -months)))',
        },
        { key: 'total', expr: 'emi * months' },
        { key: 'interest', expr: 'total - amount' },
      ],
      display: [
        { key: 'emi', label: 'Monthly payment', as: 'currency', currency: 'USD', emphasis: true },
        { key: 'total', label: 'Total paid', as: 'currency', currency: 'USD' },
        { key: 'interest', label: 'Total interest', as: 'currency', currency: 'USD' },
      ],
      store: store('calculations', 'Saved calculations'),
    },
  },
  {
    id: 'investment-growth',
    keywords: ['invest', 'compound', 'sip', 'growth', 'returns', 'interest'],
    spec: {
      v: 1,
      title: 'Investment growth calculator',
      tagline: 'See how a monthly contribution compounds',
      category: 'finance',
      tags: ['investing', 'compound'],
      layout: 'form-result',
      fields: [
        {
          key: 'start',
          type: 'number',
          label: 'Starting amount',
          default: 5000,
          min: 0,
          max: 100000000,
          step: 500,
          format: 'currency',
          currency: 'USD',
        },
        {
          key: 'monthly',
          type: 'number',
          label: 'Monthly contribution',
          default: 300,
          min: 0,
          max: 1000000,
          step: 50,
          format: 'currency',
          currency: 'USD',
        },
        {
          key: 'rate',
          type: 'range',
          label: 'Annual return',
          default: 7,
          min: 0,
          max: 30,
          step: 0.1,
          unit: '%',
        },
        { key: 'years', type: 'range', label: 'Years', default: 20, min: 1, max: 60, step: 1 },
      ],
      compute: [
        { key: 'r', expr: 'rate / 1200' },
        { key: 'n', expr: 'years * 12' },
        { key: 'growth', expr: 'pow(1 + r, n)' },
        { key: 'future', expr: 'start * growth + monthly * iif(r == 0, n, (growth - 1) / r)' },
        { key: 'paidIn', expr: 'start + monthly * n' },
        { key: 'gain', expr: 'future - paidIn' },
      ],
      display: [
        { key: 'future', label: 'Future value', as: 'currency', currency: 'USD', emphasis: true },
        { key: 'paidIn', label: 'Total paid in', as: 'currency', currency: 'USD' },
        { key: 'gain', label: 'Growth', as: 'currency', currency: 'USD' },
      ],
      store: store('projections', 'Saved projections'),
    },
  },
  {
    id: 'tip-split',
    keywords: ['tip', 'split', 'bill', 'restaurant', 'dinner'],
    spec: {
      v: 1,
      title: 'Tip and bill splitter',
      tagline: 'Tip, total and each person’s share',
      category: 'finance',
      tags: ['tip', 'bill'],
      layout: 'form-result',
      fields: [
        {
          key: 'bill',
          type: 'number',
          label: 'Bill',
          default: 86,
          min: 0,
          max: 100000,
          step: 1,
          format: 'currency',
          currency: 'USD',
        },
        {
          key: 'tipPct',
          type: 'range',
          label: 'Tip',
          default: 15,
          min: 0,
          max: 50,
          step: 1,
          unit: '%',
        },
        { key: 'people', type: 'number', label: 'People', default: 2, min: 1, max: 50, step: 1 },
      ],
      compute: [
        { key: 'tip', expr: 'bill * tipPct / 100' },
        { key: 'total', expr: 'bill + tip' },
        { key: 'each', expr: 'total / people' },
      ],
      display: [
        { key: 'each', label: 'Each person pays', as: 'currency', currency: 'USD', emphasis: true },
        { key: 'tip', label: 'Tip', as: 'currency', currency: 'USD' },
        { key: 'total', label: 'Total', as: 'currency', currency: 'USD' },
      ],
      store: { mode: 'off', collection: 'records', save: ['inputs', 'outputs'], extra: [] },
    },
  },
  {
    id: 'bmi',
    keywords: ['bmi', 'weight', 'height', 'body mass'],
    spec: {
      v: 1,
      title: 'BMI calculator',
      tagline: 'Body mass index from weight and height',
      category: 'health',
      tags: ['health', 'bmi'],
      layout: 'form-result',
      fields: [
        {
          key: 'weight',
          type: 'number',
          label: 'Weight',
          default: 70,
          min: 20,
          max: 300,
          step: 0.5,
          unit: 'kg',
        },
        {
          key: 'height',
          type: 'number',
          label: 'Height',
          default: 170,
          min: 80,
          max: 250,
          step: 1,
          unit: 'cm',
        },
      ],
      compute: [
        { key: 'm', expr: 'height / 100' },
        { key: 'bmi', expr: 'weight / (m * m)' },
        { key: 'band', expr: 'iif(bmi < 18.5, 1, iif(bmi < 25, 2, iif(bmi < 30, 3, 4)))' },
      ],
      display: [
        { key: 'bmi', label: 'BMI', as: 'number', decimals: 1, emphasis: true },
        { key: 'band', label: 'Band (1 under, 2 healthy, 3 over, 4 obese)', as: 'integer' },
      ],
      store: store('measurements', 'Saved measurements'),
    },
  },
  {
    id: 'discount-tax',
    keywords: ['discount', 'sale', 'tax', 'gst', 'vat', 'price'],
    spec: {
      v: 1,
      title: 'Discount and tax calculator',
      tagline: 'Final price after discount and tax',
      category: 'finance',
      tags: ['discount', 'tax'],
      layout: 'form-result',
      fields: [
        {
          key: 'price',
          type: 'number',
          label: 'Price',
          default: 120,
          min: 0,
          max: 10000000,
          step: 1,
          format: 'currency',
          currency: 'USD',
        },
        {
          key: 'discount',
          type: 'range',
          label: 'Discount',
          default: 20,
          min: 0,
          max: 100,
          step: 1,
          unit: '%',
        },
        {
          key: 'taxRate',
          type: 'range',
          label: 'Tax',
          default: 8,
          min: 0,
          max: 40,
          step: 0.5,
          unit: '%',
        },
      ],
      compute: [
        { key: 'saved', expr: 'price * discount / 100' },
        { key: 'net', expr: 'price - saved' },
        { key: 'tax', expr: 'net * taxRate / 100' },
        { key: 'final', expr: 'net + tax' },
      ],
      display: [
        { key: 'final', label: 'Final price', as: 'currency', currency: 'USD', emphasis: true },
        { key: 'saved', label: 'You save', as: 'currency', currency: 'USD' },
        { key: 'tax', label: 'Tax', as: 'currency', currency: 'USD' },
      ],
      store: { mode: 'off', collection: 'records', save: ['inputs', 'outputs'], extra: [] },
    },
  },
  {
    id: 'savings-goal',
    keywords: ['goal', 'save', 'saving', 'savings', 'target'],
    spec: {
      v: 1,
      title: 'Savings goal planner',
      tagline: 'How much to set aside each month',
      category: 'planning',
      tags: ['savings', 'goal'],
      layout: 'form-result',
      fields: [
        {
          key: 'goal',
          type: 'number',
          label: 'Goal',
          default: 12000,
          min: 1,
          max: 100000000,
          step: 100,
          format: 'currency',
          currency: 'USD',
        },
        {
          key: 'have',
          type: 'number',
          label: 'Already saved',
          default: 1500,
          min: 0,
          max: 100000000,
          step: 100,
          format: 'currency',
          currency: 'USD',
        },
        {
          key: 'months',
          type: 'number',
          label: 'Months to reach it',
          default: 18,
          min: 1,
          max: 600,
          step: 1,
        },
      ],
      compute: [
        { key: 'left', expr: 'max(goal - have, 0)' },
        { key: 'perMonth', expr: 'left / months' },
        { key: 'progress', expr: 'min(have / goal * 100, 100)' },
      ],
      display: [
        {
          key: 'perMonth',
          label: 'Save each month',
          as: 'currency',
          currency: 'USD',
          emphasis: true,
        },
        { key: 'left', label: 'Still to save', as: 'currency', currency: 'USD' },
        { key: 'progress', label: 'Progress', as: 'percent', decimals: 0 },
      ],
      store: store('plans', 'Saved plans'),
    },
  },
];

export function matchTemplate(prompt: string): Template | null {
  const text = prompt.toLowerCase();
  let best: Template | null = null;
  let bestScore = 0;
  for (const t of TEMPLATES) {
    const score = t.keywords.filter((k) => new RegExp(`\\b${k}`).test(text)).length;
    if (score > bestScore) {
      best = t;
      bestScore = score;
    }
  }
  return best;
}
