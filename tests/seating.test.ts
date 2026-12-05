// Who sits where: seats are kept, a click picks the next one's seat, the departed free theirs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assignSeats } from '../src/client/features/crew/seating.js';

const ids = (...n: string[]) => n.map((id) => ({ id }));

test('newcomers take the first free seats, in order, and keep them', () => {
  const seatOf = new Map<string, number>();
  assignSeats(seatOf, ids('a', 'b'), 10, null);
  assert.deepEqual([...seatOf], [['a', 1], ['b', 2]]);
  assignSeats(seatOf, ids('b', 'a', 'c'), 10, null);
  assert.deepEqual(seatOf.get('a'), 1); assert.deepEqual(seatOf.get('c'), 3);
});

test('a clicked seat goes to the next newcomer, when it is free and real', () => {
  const seatOf = new Map<string, number>();
  assignSeats(seatOf, ids('a'), 10, 6);
  assert.equal(seatOf.get('a'), 6);
  assignSeats(seatOf, ids('a', 'b'), 10, 6);
  assert.equal(seatOf.get('b'), 1, 'taken: the first free one instead');
  assignSeats(seatOf, ids('a', 'b', 'c'), 10, 42);
  assert.equal(seatOf.get('c'), 2, 'no such seat: the first free one instead');
  assignSeats(seatOf, ids('a', 'b', 'c', 'd'), 10, 0);
  assert.equal(seatOf.get('d'), 3, "the captain's chair is never given away");
});

test('the departed free their seats for the next', () => {
  const seatOf = new Map<string, number>();
  assignSeats(seatOf, ids('a', 'b', 'c'), 10, null);
  assignSeats(seatOf, ids('a', 'c'), 10, null);
  assert.equal(seatOf.has('b'), false);
  assignSeats(seatOf, ids('a', 'c', 'd'), 10, null);
  assert.equal(seatOf.get('d'), 2, "b's seat");
});
