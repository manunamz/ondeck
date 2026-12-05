// The deck's seats: yours at the back, four at the helm facing the window, the rest at banks on the
// walls; every seat inside the room, nobody on top of anyone, every bank's places contiguous.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPTAIN } from '../src/client/core/view.js';
import { CORE, CORE_R, HELM_SEATS, R_WALL, SEATS, seatAt } from '../src/client/world/deck/layout.js';

test('the captain sits at the back, raised, facing the window', () => {
  const s = seatAt(0);
  assert.equal(s.kind, 'captain');
  assert.equal(s.position.x, CAPTAIN.x); assert.equal(s.position.z, CAPTAIN.z);
  assert.ok(s.position.y > 0, 'on the step');
  assert.ok(s.look.z < -5, 'looking at the window');
});

test('the helm is four chairs on an arc in front, all facing the window and the core, with consoles ahead of them', () => {
  for (let i = 1; i <= HELM_SEATS; i++) {
    const s = seatAt(i);
    assert.equal(s.kind, 'chair');
    assert.ok(s.position.z < CAPTAIN.z - 2, `seat ${i} is well in front of the captain`);
    assert.ok(Math.hypot(s.position.x - CAPTAIN.x, s.position.z - CAPTAIN.z) > 3.5, `seat ${i} leaves the captain room`);
    const facing = [-Math.sin(s.yaw), -Math.cos(s.yaw)], ahead = [0 - s.position.x, -R_WALL + 1 - s.position.z];
    const len = Math.hypot(...ahead);
    assert.ok((facing[0] * ahead[0] + facing[1] * ahead[1]) / len > 0.98, `seat ${i} faces the window`);
    assert.ok(s.look.z < s.position.z, `seat ${i}'s console is ahead of it`);
  }
});

test('every wall seat is inside the room, faces its wall, and sits in a contiguous bank', () => {
  for (let i = HELM_SEATS + 1; i < SEATS; i++) {
    const s = seatAt(i);
    assert.equal(s.kind, 'wall');
    assert.ok(Math.hypot(s.position.x, s.position.z) < R_WALL, `seat ${i} is inside the walls`);
    assert.ok(s.look.y > 1.2, `seat ${i} looks up at a screen`);
    const out = [s.look.x - s.position.x, s.look.z - s.position.z], facing = [-Math.sin(s.yaw), -Math.cos(s.yaw)];
    assert.ok((out[0] * facing[0] + out[1] * facing[1]) / Math.hypot(...out) > 0.99, `seat ${i} faces its terminal`);
    assert.ok(s.bank, `seat ${i} is in a bank`);
    const first = i - s.bank!.index;
    assert.equal(seatAt(first).bank!.index, 0, 'the bank starts at its first seat');
    assert.equal(seatAt(first).bank!.key, s.bank!.key, 'and the key is shared along it');
  }
});

test('nobody sits on top of anyone, or on the core', () => {
  for (let i = 0; i < SEATS; i++) {
    const a = seatAt(i);
    assert.ok(Math.hypot(a.position.x - CORE.x, a.position.z - CORE.z) > CORE_R, `seat ${i} is off the core`);
    for (let j = i + 1; j < SEATS; j++) {
      const b = seatAt(j);
      assert.ok(Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) > 0.9, `seats ${i} and ${j} keep their distance`);
    }
  }
});
