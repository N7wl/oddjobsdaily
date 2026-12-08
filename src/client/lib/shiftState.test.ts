/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  arrivalsAt,
  boardItems,
  draftAssignment,
  expiringJobs,
  initialPlayState,
  isFree,
  lobbySeats,
  makePlayReducer,
  seatLobby,
  sendHint,
  statesAt,
  unfilledExpiring,
} from './shiftState.ts';
import type { PlayAction, PlayState } from './shiftState.ts';
import { NINE_AM, testPuzzle } from './testShift.ts';

const puzzle = testPuzzle();
const reducer = makePlayReducer(puzzle);
const run = (state: PlayState, ...actions: PlayAction[]): PlayState => actions.reduce(reducer, state);
const job = (id: string) => {
  const found = puzzle.jobs.find((j) => j.id === id);
  assert.ok(found);
  return found;
};

void test('seats are stable: a newcomer takes the seat a hire left', () => {
  assert.deepEqual(seatLobby([null, null, null], ['a', 'b', 'c']), ['a', 'b', 'c']);
  assert.deepEqual(seatLobby(['a', 'b', 'c'], ['a', 'c', 'd']), ['a', 'd', 'c']);
  // nobody new: the seat stays empty
  assert.deepEqual(seatLobby(['a', 'b', 'c'], ['a', 'c']), ['a', null, 'c']);
  // more newcomers than empty seats: the row grows
  assert.deepEqual(seatLobby(['a', 'b'], ['a', 'b', 'c']), ['a', 'b', 'c']);
});

void test('the 9am lobby is the five starting applicants, all free', () => {
  assert.deepEqual(lobbySeats(puzzle, [], 0), ['w1', 'w2', 'w3', 'w4', 'w5']);
  const states = statesAt(puzzle, [], 0);
  assert.ok(['w1', 'w2', 'w3', 'w4', 'w5'].every((id) => isFree(states, id)));
  assert.equal(isFree(states, 'q1'), false, 'a queued walk-in is not in the lobby');
  assert.deepEqual(arrivalsAt(puzzle, [], 0), []);
});

void test('people at an interview keep their seat but are not free', () => {
  const states = statesAt(puzzle, NINE_AM, 0);
  assert.equal(states.get('w1')?.where, 'interview');
  assert.equal(states.get('w1')?.freeAt, 1);
  assert.equal(isFree(states, 'w1'), false);
  assert.deepEqual(lobbySeats(puzzle, NINE_AM, 0), ['w1', 'w2', 'w3', 'w4', 'w5']);
});

void test('hired applicants leave, walk-ins take their seats, the rejected one is back with the trait known', () => {
  assert.deepEqual(lobbySeats(puzzle, NINE_AM, 1), ['q1', 'w2', 'q2', 'w4', 'w5']);
  assert.deepEqual(
    arrivalsAt(puzzle, NINE_AM, 1).map((w) => w.id),
    ['q1', 'q2']
  );
  const states = statesAt(puzzle, NINE_AM, 1);
  assert.equal(states.get('w1')?.where, 'hired');
  assert.equal(states.get('w4')?.where, 'lobby');
  assert.equal(states.get('w4')?.traitKnown, true);
  assert.equal(states.get('w2')?.traitKnown, false);
  assert.deepEqual(arrivalsAt(puzzle, NINE_AM, 2), []);
});

void test('the board shows open posts (never the ones still to come), sends, and results only once they are back', () => {
  const nine = boardItems(puzzle, 0, []);
  assert.deepEqual(
    nine.map((i) => [i.job.id, i.state]),
    [
      ['p1', 'open'],
      ['p2', 'open'],
    ]
  );
  const sent = boardItems(puzzle, 0, NINE_AM);
  assert.equal(sent.find((i) => i.job.id === 'p1')?.state, 'sent');
  assert.equal(sent.find((i) => i.job.id === 'p1')?.result, null, 'nothing leaks while the interview runs');
  const ten = boardItems(puzzle, 1, NINE_AM);
  const p2 = ten.find((i) => i.job.id === 'p2');
  assert.equal(p2?.state, 'done');
  assert.equal(p2?.doneAt, 1);
  assert.deepEqual(
    p2?.result?.outcomes.map((o) => o.rating),
    ['great', 'rejected']
  );
  // p4 closes at 11am with nobody sent
  const eleven = boardItems(puzzle, 2, NINE_AM);
  const p4 = eleven.find((i) => i.job.id === 'p4');
  assert.equal(p4?.state, 'done');
  assert.equal(p4?.result?.outcomes.length, 0);
  // a team sent at 10am is out at 11am
  const withTeam = [...NINE_AM, { jobId: 'p3', workerIds: ['w2', 'w5', 'q1'], hour: 1 }];
  assert.equal(boardItems(puzzle, 2, withTeam).find((i) => i.job.id === 'p3')?.state, 'out');
});

void test('the Send button says what is missing', () => {
  assert.equal(sendHint(job('p1'), []).button, 'Pick someone');
  assert.equal(sendHint(job('p1'), ['A']).button, 'Send');
  assert.equal(sendHint(job('p2'), []).button, 'Pick 1 or 2');
  assert.equal(sendHint(job('p2'), ['A']).button, 'Send 1');
  assert.match(sendHint(job('p2'), ['A']).note, /1 opening stays empty/);
  assert.equal(sendHint(job('p2'), ['A', 'B']).button, 'Send 2');
  assert.equal(sendHint(job('p3'), []).button, 'Pick 3 people');
  assert.equal(sendHint(job('p3'), ['A']).button, 'Pick 2 more');
  assert.equal(sendHint(job('p3'), ['A', 'B']).button, 'Pick 1 more');
  assert.equal(sendHint(job('p3'), ['A', 'B', 'C']).button, 'Send team');
});

void test('picking: one opening swaps, two openings stop at two, busy people cannot be picked', () => {
  const start = initialPlayState(null);
  const one = run(start, { type: 'selectJob', jobId: 'p1' }, { type: 'toggleWorker', workerId: 'w1' });
  assert.deepEqual(one.draftWorkerIds, ['w1']);
  assert.deepEqual(run(one, { type: 'toggleWorker', workerId: 'w2' }).draftWorkerIds, ['w2']);
  assert.deepEqual(run(one, { type: 'toggleWorker', workerId: 'w1' }).draftWorkerIds, []);

  const two = run(
    start,
    { type: 'selectJob', jobId: 'p2' },
    { type: 'toggleWorker', workerId: 'w3' },
    { type: 'toggleWorker', workerId: 'w4' },
    { type: 'toggleWorker', workerId: 'w5' }
  );
  assert.deepEqual(two.draftWorkerIds, ['w3', 'w4']);

  const busy = run(
    { ...start, assignments: NINE_AM },
    { type: 'selectJob', jobId: 'p1' },
    { type: 'toggleWorker', workerId: 'w3' }
  );
  // p1 already has someone on it, so it cannot even be selected
  assert.equal(busy.selectedJobId, null);
  assert.deepEqual(busy.draftWorkerIds, []);
  assert.equal(run(start, { type: 'toggleWorker', workerId: 'w1' }).draftWorkerIds.length, 0, 'no post selected');
});

void test('sending needs a legal send; the team post needs exactly three', () => {
  const atTen: PlayState = { ...initialPlayState(null), hour: 1 };
  const twoPicked = run(
    atTen,
    { type: 'selectJob', jobId: 'p3' },
    { type: 'toggleWorker', workerId: 'w1' },
    { type: 'toggleWorker', workerId: 'w2' }
  );
  assert.deepEqual(draftAssignment(twoPicked), { jobId: 'p3', workerIds: ['w1', 'w2'], hour: 1 });
  assert.equal(run(twoPicked, { type: 'send' }).assignments.length, 0, 'two of three is not a send');
  const sent = run(twoPicked, { type: 'toggleWorker', workerId: 'w5' }, { type: 'send' });
  assert.deepEqual(sent.assignments, [{ jobId: 'p3', workerIds: ['w1', 'w2', 'w5'], hour: 1 }]);
  assert.equal(sent.selectedJobId, null);
  assert.deepEqual(sent.draftWorkerIds, []);
});

void test('a send can be called back until Next hour is pressed', () => {
  const sent = run(
    initialPlayState(null),
    { type: 'selectJob', jobId: 'p1' },
    { type: 'toggleWorker', workerId: 'w1' },
    { type: 'send' }
  );
  assert.equal(sent.assignments.length, 1);
  assert.equal(run(sent, { type: 'undoJob', jobId: 'p1' }).assignments.length, 0);
  const later = run(sent, { type: 'nextHour' });
  assert.equal(later.hour, 1);
  assert.equal(run(later, { type: 'undoJob', jobId: 'p1' }).assignments.length, 1, 'too late to call back');
});

void test('Next hour asks twice only while a closing post could still be filled', () => {
  assert.deepEqual(
    expiringJobs(puzzle, 0, []).map((j) => j.id),
    ['p2']
  );
  assert.equal(unfilledExpiring(puzzle, 0, []).length, 1);
  assert.equal(unfilledExpiring(puzzle, 0, NINE_AM).length, 0, 'p2 has people on it');
  const armed = run(initialPlayState(null), { type: 'arm' });
  assert.equal(armed.armed, true);
  assert.equal(run(armed, { type: 'selectJob', jobId: 'p1' }).armed, false);
  // the shift ends at hour 7: nextHour does nothing there
  const end: PlayState = { ...initialPlayState(null), hour: 7 };
  assert.equal(run(end, { type: 'nextHour' }).hour, 7);
});

void test('nextHour with keep: the open sheet stays with its picks while the post is open, else it goes', () => {
  const reducer = makePlayReducer(puzzle);
  const open = puzzle.jobs.find((j) => j.arrives === 0 && j.patience >= 2);
  const closing = puzzle.jobs.find((j) => j.arrives === 0 && j.patience === 1);
  if (open) {
    let s = reducer(initialPlayState(null), { type: 'selectJob', jobId: open.id });
    s = reducer(s, { type: 'toggleWorker', workerId: 'w1' });
    const kept = reducer(s, { type: 'nextHour', keep: true });
    assert.equal(kept.hour, 1);
    assert.equal(kept.selectedJobId, open.id);
    assert.deepEqual(kept.draftWorkerIds, s.draftWorkerIds);
    const dropped = reducer(s, { type: 'nextHour' });
    assert.equal(dropped.selectedJobId, null);
  }
  if (closing) {
    const s = reducer(initialPlayState(null), { type: 'selectJob', jobId: closing.id });
    const next = reducer(s, { type: 'nextHour', keep: true });
    assert.equal(next.selectedJobId, null, 'an expired post is not kept');
  }
  assert.ok(open ?? closing, 'the test shift has a 9am post');
});
