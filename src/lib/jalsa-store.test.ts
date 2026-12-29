// @ts-nocheck -- matches the project's Bun test runner configuration.
import { describe, expect, test } from 'bun:test';
import { mergeJalsaMessages, parseJalsaHistory, validJalsaText, type JalsaMessage } from './jalsa-store';
const queued: JalsaMessage = { id: 'a', peer_id: 'b', sender_id: 'c', text: 'hello', delivery: 'queued', created_at: '2026-10-20T04:00:00Z' };
describe('Jalsa offline queue', () => {
  test('merges offline and online messages without duplicating a message', () => {
    expect(mergeJalsaMessages([queued], [{ ...queued, delivery: 'sent' }])).toEqual([{ ...queued, delivery: 'sent' }]);
  });
  test('does not revert an acknowledged offline message to queued during sync', () => {
    expect(mergeJalsaMessages([{ ...queued, delivery: 'sent' }], [queued])[0]?.delivery).toBe('sent');
  });
  test('rejects blank messages and messages over the transport limit', () => {
    expect(validJalsaText(' ')).toBe(false);
    expect(validJalsaText('a'.repeat(1000))).toBe(true);
    expect(validJalsaText('a'.repeat(1001))).toBe(false);
  });
});
describe('Jalsa history validation', () => {
  test('drops corrupted peers/messages instead of crashing the chat', () => {
    const parsed = parseJalsaHistory({ peers: [{ id: 'p1', name: 'Ali' }, { id: 5 }, null, { id: 'p1', name: 'Ali 2' }], messages: [queued, { id: 'x' }, { ...queued, id: 'b', delivery: 'bogus' }, { ...queued, id: 'c', created_at: 'nope' }] });
    expect(parsed.peers).toEqual([{ id: 'p1', name: 'Ali 2' }]);
    expect(parsed.messages.map(m => m.id)).toEqual(['a']);
  });
  test('non-object history becomes empty', () => {
    expect(parseJalsaHistory('junk')).toEqual({ peers: [], messages: [] });
  });
});
