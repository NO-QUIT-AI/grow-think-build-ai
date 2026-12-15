import type { UIMessage } from 'ai';

export function textOf(message: UIMessage | undefined) {
  return message?.parts.filter(p => p.type === 'text').map(p => p.type === 'text' ? p.text : '').join('\n') ?? '';
}
export function currentTask(messages: UIMessage[]) {
  let start = messages.findLastIndex(m => m.role === 'user' && !/^(continue|resume|\?+|approved plan[^]*|approved cost[^]*)[.!\s]*$/i.test(textOf(m).trim()));
  if (start < 0) start = 0;
  return messages.slice(start).filter(m => m.role === 'user' || m.role === 'assistant');
}
/** Interrupted calls never travel to providers without a corresponding result. */
export function repairHistory(messages: UIMessage[]): UIMessage[] {
  return messages.map(m => ({ ...m, parts: m.parts.flatMap(p => {
    if (!(p.type.startsWith('tool-') || p.type === 'dynamic-tool')) return [p];
    const t = p as unknown as Record<string, unknown>;
    if (!t['input'] || t['state'] === 'input-streaming') return [];
    if (t['state'] === 'output-available' || t['state'] === 'output-error' || t['state'] === 'output-denied') return [p];
    return [{ ...t, state: 'output-available', output: { interrupted: true, saved: false, message: 'Execution interrupted. Check saved state before resuming; no action is confirmed.' } } as unknown as typeof p];
  }) }));
}
export const CONTINUOUS_BUILD_TOOLS = new Set(['build_website', 'website_start', 'website_finish', 'file_edit', 'file_undo', 'create_app_blueprint', 'create_domains', 'save_knowledge', 'recall_knowledge', 'memory_search']);
export function canContinueTool(name: string, building: boolean) { return building && CONTINUOUS_BUILD_TOOLS.has(name); }
export function restoreChunks(messages: UIMessage[], chunks: { add: (key: string, code: string, part: number, done: boolean) => unknown }) {
  for (const m of messages) for (const p of m.parts) {
    if (p.type !== 'tool-build_website' && p.type !== 'tool-file_edit') continue;
    const t = p as unknown as { input?: { html?: string; content?: string; part?: number; done?: boolean; memoryId?: string }; output?: { received?: number; saved?: boolean } };
    if (!t.input || (!t.output?.received && !t.output?.saved)) continue;
    const code = t.input.html ?? t.input.content;
    if (typeof code === 'string') chunks.add(p.type === 'tool-build_website' ? 'build' : `edit:${t.input.memoryId}`, code, t.input.part ?? 1, t.input.done ?? true);
  }
}
