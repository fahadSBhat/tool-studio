import {
  COLOUR_QUESTION,
  COLOUR_QUESTION_TEXT,
  STYLE_PRESETS,
  colourOptions,
  pickedColours,
  styleOptions,
} from './agent.styles';
import type { StyleName } from './agent.styles';
import type { Answer, Base, Intake, PlanOutcome, Question, Tier } from './agent.schemas';

export const MAX_ANSWERS = 10;

const STOP_PHRASE =
  /\b(build it as[ -]?is|as it is|just build( it)?|go ahead and build|your choice)\b/i;

export const wantsToStop = (prompt: string, answers: Answer[]): boolean => {
  if (answers.length >= MAX_ANSWERS) return true;
  const last = answers[answers.length - 1];
  return STOP_PHRASE.test(prompt) || (last ? STOP_PHRASE.test(last.answer) : false);
};

const STYLE_QUESTION = /style|look|feel/i;

export type IntakeDecision = {
  tier: Tier | null;
  outcome: PlanOutcome | null;
  trace: string;
};

export type IntakeInput = {
  intake: Intake;
  prompt: string;
  answers: Answer[];
  base: Base | null;
  codeEnabled: boolean;
  style?: StyleName | null;
};

export const decideIntake = ({
  intake,
  prompt,
  answers,
  base,
  codeEnabled,
  style = null,
}: IntakeInput): IntakeDecision => {
  const asked = new Set(answers.map((entry) => entry.question.trim().toLowerCase()));
  let questions = wantsToStop(prompt, answers)
    ? []
    : intake.questions.filter((entry) => !asked.has(entry.question.trim().toLowerCase()));
  if (style) questions = questions.filter((entry) => !STYLE_QUESTION.test(entry.question));

  const fit = intake.fit === 'spec' && codeEnabled && pickedColours(answers) ? 'code' : intake.fit;
  const fresh = !base || intake.scope === 'rewrite' || (fit === 'code' && base.tier !== 'CODE');
  const asksColours = (list: Question[]) =>
    !list.some((entry) => COLOUR_QUESTION.test(entry.question));

  if (
    fit === 'spec' &&
    codeEnabled &&
    !base &&
    answers.length === 0 &&
    !wantsToStop(prompt, answers) &&
    asksColours(questions)
  ) {
    questions = [
      ...questions.slice(0, 2),
      { id: 'colours', question: COLOUR_QUESTION_TEXT, options: colourOptions() },
    ];
  }

  if (fit === 'code' && fresh && answers.length === 0 && !wantsToStop(prompt, answers)) {
    const named = STYLE_PRESETS.some((preset) =>
      prompt.toLowerCase().includes(preset.name.toLowerCase()),
    );
    const askStyle =
      !style && !named && !questions.some((entry) => STYLE_QUESTION.test(entry.question));
    const askColours = asksColours(questions);
    const added: Question[] = [
      ...(askColours
        ? [{ id: 'colours', question: COLOUR_QUESTION_TEXT, options: colourOptions() }]
        : []),
      ...(askStyle
        ? [{ id: 'style', question: 'Which style should it have?', options: styleOptions() }]
        : []),
    ];
    if (added.length) questions = [...questions.slice(0, 3 - added.length), ...added];
  }

  if (fit === 'chat' && intake.reason.trim()) {
    return {
      tier: null,
      trace: 'understand: chat',
      outcome: { status: 'reply', message: intake.reason.trim() },
    };
  }

  const codeOff = fit === 'code' && !codeEnabled;
  if (fit === 'unsupported' || codeOff) {
    return {
      tier: null,
      trace: 'understand: unsupported',
      outcome: {
        status: 'unsupported',
        message:
          (codeOff
            ? 'Custom code tools are switched off right now, so that cannot be built.'
            : intake.reason) || 'That is not something Tool Studio can build yet.',
      },
    };
  }

  const tier: Tier = fit === 'code' ? 'CODE' : 'SPEC';
  if (questions.length > 0) {
    return {
      tier,
      trace: `understand: ${questions.length} question(s)`,
      outcome: { status: 'questions', questions },
    };
  }
  return { tier, outcome: null, trace: `understand: clear (${tier})` };
};
