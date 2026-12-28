/**
 * Idea/chat intent vs build intent for the main chat.
 *
 * Live bug (2026-12-28 self-test): an idea-only request ("app ka idea do")
 * matched the broad build keywords (app/website/logo), so the build pipeline
 * forced collect_project_images/website_start and the model looped on
 * save_knowledge until the 60-step cap, never answering.
 *
 * Idea-only requests must stay plain chat: no build tools, no forced image
 * collection, short step cap, and a forced text finish.
 */

const IDEA_ASK =
  /\b(ideas?|suggest\w*|suggestions?|mashwara|mashwra|brainstorm\w*|kya banaun|kya karun|kis cheez|kaun si app|konsi app|feature ideas?)\b|خیال|مشورہ|آئیڈیا/i;

const HOW_TO =
  /\b(how (do|can|to)|kaise|kaisay|kis tarah)\b[^.?!]*\b(build|make|create|bana\w*|shuru|start)\b/i;

const EXPLICIT_NO_BUILD =
  /\b(sirf|only|bas|just)\b[^.?!]{0,40}\b(ideas?|mashwara|suggestions?|advice|batao|bata do)\b|\b(ideas?|mashwara)\b[^.?!]{0,20}\b(sirf|only)\b|\b(mat banao|banana mat|bana mat|build mat|abhi mat|don'?t build|do not build|no build|not build|build nahi|banana nahi)\b/i;

// "make an app idea" asks for an idea, not an app — strip those phrases
// before looking for a build imperative.
const IDEA_OBJECT =
  /\b(build|create|make|generate|give|do|batao)\b[^.?!]{0,30}\b(ideas?|mashwara|suggestions?)\b/gi;

const BUILD_IMPERATIVE =
  /\b(banao|bana do|bana dein|bana kar|build|create|develop|design karo|code karo|likho)\b|\bmake\b[^.?!]{0,30}\b(app|web ?site|page|game|logo|project)\b/i;

export function isIdeaOnlyRequest(text: string): boolean {
  const request = text.trim();
  if (!request) return false;
  if (EXPLICIT_NO_BUILD.test(request)) return true;
  if (!IDEA_ASK.test(request) && !HOW_TO.test(request)) return false;
  // An explicit build command wins: "is idea par website banao" builds.
  return !BUILD_IMPERATIVE.test(request.replace(IDEA_OBJECT, " "));
}

/** Tools that must never be reachable on an idea-only/chat turn. */
export const IDEA_ONLY_BLOCKED_TOOLS = [
  "build_website",
  "website_start",
  "website_finish",
  "collect_project_images",
  "create_app_blueprint",
  "create_domains",
  "file_edit",
  "file_undo",
  "generate_image_free",
] as const;

export const MAX_LEARNING_SAVES_PER_REQUEST = 2;

export function chatStepCap(building: boolean, ideaOnly: boolean): number {
  if (ideaOnly) return 8;
  return building ? 60 : 40;
}

export type StepControl =
  | { type: "text-finish" }
  | { type: "exclude-learning"; activeTools: string[] }
  | null;

/**
 * Decide the next step's tool control from the tools already called.
 * - Last allowed step: force a text answer so hitting the cap still finishes
 *   with a reply instead of a silent stop.
 * - Learning-save loop (>= cap): on chat/idea turns force the text answer;
 *   during a real build only remove the learning tools so the build itself
 *   is never aborted by optional learning.
 */
export function nextStepControl(options: {
  stepNumber: number;
  cap: number;
  building: boolean;
  calledToolNames: readonly string[];
  allToolNames: readonly string[];
}): StepControl {
  const { stepNumber, cap, building, calledToolNames, allToolNames } = options;
  if (stepNumber >= cap - 1) return { type: "text-finish" };
  const learningSaves = calledToolNames.filter((name) => name === "save_knowledge").length;
  if (learningSaves < MAX_LEARNING_SAVES_PER_REQUEST) return null;
  if (!building) return { type: "text-finish" };
  return {
    type: "exclude-learning",
    activeTools: allToolNames.filter(
      (name) => name !== "save_knowledge" && name !== "recall_knowledge",
    ),
  };
}
