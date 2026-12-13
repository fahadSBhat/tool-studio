export const COMPOSER_MAX_LENGTH = 4000;

export const CHAT_TEXT = {
  heroTitle: 'What do you want to build?',
  heroBody:
    'Describe a small tool in plain English. A planner asks about anything missing, then an executor builds it. Try one of these:',
  planning: 'Thinking it through',
  building: 'Building your tool',
  questionsTitle: 'A few questions first',
  questionsHint: 'Pick an option or type your own answer. Or let me choose for you.',
  answerPlaceholder: 'Type your answer...',
  dismissError: 'Dismiss error',
  codeNotice:
    'This needs custom code. It runs in a sandbox with no network access and cannot be checked or fixed automatically like a form tool. Anything it saves stays private to you and to this tool.',
  continue: 'Continue',
  delegate: 'You choose for me',
  cancel: 'Cancel',
  planTitle: 'Here is the plan:',
  build: 'Build it',
  willDo: 'What it will do',
  fields: 'Fields',
  layout: 'Layout',
  sketchLabel: 'Rough sketch of the screen and its flow',
  assumed: 'Assumed for you',
  previewAction: 'Preview',
  restore: 'Restore',
  generate: 'Generate',
  refine: 'Refine',
  working: 'Working...',
  reviewPlan: 'Review plan',
  promptLabel: 'Describe your tool',
  newPlaceholder: 'Describe your tool, e.g. a loan EMI calculator with amount, rate and tenure...',
  refinePlaceholder: 'Ask for a change, e.g. add a down payment field...',
  privacy:
    'Anything typed into a generated tool stays in that viewer browser unless the tool saves results. Do not paste passwords or keys into requests.',
  delegateAnswer: 'Your choice',
} as const;
