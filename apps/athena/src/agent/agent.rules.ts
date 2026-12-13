import { STYLE_PRESETS, styleOptions } from './agent.styles';
import type { StyleName } from './agent.styles';
import type { Answer, Base, Intake, PlanOutcome, Tier } from './agent.schemas';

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
  const fresh = !base || intake.scope === 'rewrite';
  if (intake.fit === 'code' && fresh && answers.length === 0 && !style) {
    const named = STYLE_PRESETS.some((preset) =>
      prompt.toLowerCase().includes(preset.name.toLowerCase()),
    );
    const styleAsked = questions.some((entry) => STYLE_QUESTION.test(entry.question));
    if (!named && !styleAsked && !wantsToStop(prompt, answers)) {
      questions = [
        ...questions.slice(0, 2),
        { id: 'style', question: 'Which style should it have?', options: styleOptions() },
      ];
    }
  }

  // A greeting or plain question is answered by this one call; nothing is planned or built.
  if (intake.fit === 'chat' && intake.reason.trim()) {
    return {
      tier: null,
      trace: 'understand: chat',
      outcome: { status: 'reply', message: intake.reason.trim() },
    };
  }

  const codeOff = intake.fit === 'code' && !codeEnabled;
  if (intake.fit === 'unsupported' || codeOff) {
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

  const tier: Tier = intake.fit === 'code' ? 'CODE' : 'SPEC';
  if (questions.length > 0) {
    return {
      tier,
      trace: `understand: ${questions.length} question(s)`,
      outcome: { status: 'questions', questions },
    };
  }
  return { tier, outcome: null, trace: `understand: clear (${tier})` };
};
