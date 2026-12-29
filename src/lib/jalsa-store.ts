export const JALSA_EVENT = 'nqai-jalsa-change';
export const MAX_JALSA_TEXT = 1000;
export type JalsaIdentity = { id: string; name: string };
export type JalsaMessage = { id: string; peer_id: string; sender_id: string; text: string; delivery: 'queued' | 'sent' | 'received'; created_at: string };
export type JalsaHistory = { peers: JalsaIdentity[]; messages: JalsaMessage[] };
export function mergeJalsaMessages(local: JalsaMessage[], incoming: JalsaMessage[]): JalsaMessage[] {
  const map = new Map(local.map(m => [m.id, m]));
  for (const m of incoming) {
    const old = map.get(m.id);
    map.set(m.id, old && old.delivery !== 'queued' && m.delivery === 'queued' ? old : m);
  }
  return [...map.values()].sort((a,b) => a.created_at.localeCompare(b.created_at));
}
export function validJalsaText(text: string) { return text.trim().length > 0 && text.length <= MAX_JALSA_TEXT; }
export function setJalsaEnabled(enabled: boolean) {
  localStorage.setItem('nqai_jalsa', enabled ? '1' : '0');
  window.dispatchEvent(new Event(JALSA_EVENT));
}
export function loadJalsaIdentity(): JalsaIdentity {
  try {
    const saved = JSON.parse(localStorage.getItem('nqai_jalsa_identity') ?? 'null');
    if (saved && typeof saved.id === 'string' && typeof saved.name === 'string') return saved;
  } catch { /* New local identity when storage is invalid. */ }
  const identity = { id: crypto.randomUUID(), name: 'Builder' };
  saveJalsaIdentity(identity);
  return identity;
}
export function saveJalsaIdentity(identity: JalsaIdentity) { localStorage.setItem('nqai_jalsa_identity', JSON.stringify(identity)); }
export function parseJalsaHistory(value: unknown): JalsaHistory {
  const saved = value as Partial<JalsaHistory> | null;
  if (!saved || !Array.isArray(saved.peers) || !Array.isArray(saved.messages)) return { peers: [], messages: [] };
  const peers = saved.peers.filter((peer): peer is JalsaIdentity => !!peer && typeof peer.id === 'string' && peer.id.length > 0 && peer.id.length <= 64 && typeof peer.name === 'string' && peer.name.trim().length > 0).map(peer => ({ id: peer.id, name: peer.name.slice(0, 50) }));
  const messages = saved.messages.filter((m): m is JalsaMessage => !!m && typeof m.id === 'string' && typeof m.peer_id === 'string' && typeof m.sender_id === 'string' && typeof m.text === 'string' && validJalsaText(m.text) && ['queued','sent','received'].includes(m.delivery) && Number.isFinite(Date.parse(m.created_at)));
  return { peers: [...new Map(peers.map(peer => [peer.id, peer])).values()], messages: mergeJalsaMessages([], messages) };
}
export function loadJalsaHistory(key: string): JalsaHistory {
  try { return parseJalsaHistory(JSON.parse(localStorage.getItem(`nqai_jalsa_history_${key}`) ?? 'null')); }
  catch { return { peers: [], messages: [] }; }
}
export function saveJalsaHistory(key: string, history: JalsaHistory) {
  localStorage.setItem(`nqai_jalsa_history_${key}`, JSON.stringify(history));
}