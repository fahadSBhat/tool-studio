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

/** Most answers kept before the agent decides on its own: about four rounds of two or three questions. */
export const MAX_ANSWERS = 10;

const STOP_PHRASE =
  /\b(build it as[ -]?is|as it is|just build( it)?|go ahead and build|your choice)\b/i;

/** True when the user wants to stop being asked: they said so, handed the choice over, or answered enough. */
export const wantsToStop = (prompt: string, answers: Answer[]): boolean => {
  if (answers.length >= MAX_ANSWERS) return true;
  const last = answers[answers.length - 1];
  return STOP_PHRASE.test(prompt) || (last ? STOP_PHRASE.test(last.answer) : false);
};

/** A question about how the tool should look, whoever wrote it. */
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
  /** The style the user already chose and the studio remembered. With one, the style question is never asked. */
  style?: StyleName | null;
};

/**
 * What to do with the intake reply. Plain rules with no framework in them, so the LangGraph and ADK
 * planners behave identically: keep asking until the request is clear or the user says to stop, add a
 * style question for new custom interfaces, answer a greeting directly, and allow code tools only when
 * they are switched on.
 */
export const decideIntake = ({
  intake,
  prompt,
  answers,
  base,
  codeEnabled,
  style = null,
}: IntakeInput): IntakeDecision => {
  // Keep asking round after round until the request is clear. It stops when the user says to build
  // it as it is, hands the choice over, or after a generous cap so a chat can never loop forever.
  const asked = new Set(answers.map((entry) => entry.question.trim().toLowerCase()));
  let questions = wantsToStop(prompt, answers)
    ? []
    : intake.questions.filter((entry) => !asked.has(entry.question.trim().toLowerCase()));
  // The model is told not to ask about style, and sometimes does anyway. With a style already chosen, no
  // question about it is worth asking, whoever wrote it.
  if (style) questions = questions.filter((entry) => !STYLE_QUESTION.test(entry.question));

  // Anything with its own interface gets a visual style choice, unless the user already named one in this
  // request or chose one earlier: a style is set once, then remembered.
  // Moving a form tool to code (to give it colours, say) is a new build too, whatever scope the model gave.
  //
  // A form tool has one fixed look and cannot take colours. So when someone picks a palette for what the
  // planner took for a form, the tool becomes a code tool built in that palette; "App colours" keeps the form.
  const fit = intake.fit === 'spec' && codeEnabled && pickedColours(answers) ? 'code' : intake.fit;
  const fresh = !base || intake.scope === 'rewrite' || (fit === 'code' && base.tier !== 'CODE');
  const asksColours = (list: Question[]) =>
    !list.some((entry) => COLOUR_QUESTION.test(entry.question));

  // A new form tool is also asked for colours, because choosing some is how it becomes a code tool.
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
    // The primary and secondary colours are asked for every new interface, so the tool is built in them.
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

  // A greeting or plain question is answered by this one call; nothing is planned or built.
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
