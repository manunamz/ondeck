// Who a line is for: @Name, several @Names, @all; and the slash orders.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ORDERS, orderOf, parseRecipients } from '../src/client/features/hud/recipients.js';

const crew = [{ name: 'Riker' }, { name: 'Data' }, { name: 'Worf' }];

test('@Name picks one, several pick each, case does not matter, and the names come out of the line', () => {
  const one = parseRecipients('@riker status report', crew);
  assert.deepEqual(one.to.map((a) => a.name), ['Riker']); assert.equal(one.rest, 'status report'); assert.equal(one.named, true);
  const two = parseRecipients('@Data @Worf hold there', crew);
  assert.deepEqual(two.to.map((a) => a.name), ['Data', 'Worf']); assert.equal(two.rest, 'hold there');
  const twice = parseRecipients('@Data @data again', crew);
  assert.equal(twice.to.length, 1);
});

test('@all and @everyone reach the whole crew', () => {
  const all = parseRecipients('@all stand down', crew);
  assert.equal(all.everyone, true); assert.equal(all.to.length, 3); assert.equal(all.rest, 'stand down');
  assert.equal(parseRecipients('@everyone hi', crew).to.length, 3);
});

test('an unknown @name stays in the text and names nobody; an email address is not a mention', () => {
  const r = parseRecipients('ask @Picard about it', crew);
  assert.equal(r.named, false); assert.equal(r.rest, 'ask @Picard about it');
  assert.equal(parseRecipients('mail data@example.com', crew).named, false);
});

test('the slash orders', () => {
  assert.equal(orderOf('/compact'), 'compact'); assert.equal(orderOf('/Stop now'), 'stop'); assert.equal(orderOf('compact'), null); assert.equal(orderOf('/compactor'), null);
  assert.equal(ORDERS.dismiss, 'Dismissed');
});
