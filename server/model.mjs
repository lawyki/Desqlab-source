// The Claude model for every AI part (grading, import, topics, translation, Typeset, Lean) unless a setting such as
// CLAUDE_MODEL, TYPESET_MODEL or LEAN_MODEL names another.
export const DEFAULT_MODEL = 'claude-opus-5-6'
// The second grader (marks.mjs) is another model than the first, so that both don't miss the same thing. GRADE_CHECK_MODEL
// names one of your own.
export const CHECK_MODEL = 'claude-sonnet-5-6'
export const secondModel = (first, own) => own || (first === CHECK_MODEL ? DEFAULT_MODEL : CHECK_MODEL)
