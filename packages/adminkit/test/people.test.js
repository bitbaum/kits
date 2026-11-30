import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mayRemove as accountMayRemove } from '@bitbaum/accountkit/auth/managers';
import { ACCESS_ACTIONS, accountName, mayRemove } from '@bitbaum/adminkit';
import { ADMIN_ACTIONS } from '@bitbaum/accountkit/auth/managers';

const m = (userId, role) => ({ userId, name: userId, email: null, role });

test('only an admin removes, nobody removes themselves, the last admin stays', () => {
  const two = [m('a1', 'admin'), m('a2', 'admin'), m('s1', 'staff')];
  const admin = { userId: 'a1', role: 'admin' };
  assert.equal(mayRemove(admin, two[1], two), true);
  assert.equal(mayRemove(admin, two[2], two), true);
  assert.equal(mayRemove(admin, two[0], two), false);
  assert.equal(mayRemove({ userId: 's1', role: 'staff' }, two[1], two), false);
  const one = [m('a1', 'admin'), m('s1', 'staff')];
  assert.equal(mayRemove({ userId: 'x', role: 'admin' }, one[0], one), false);
});

test('the same answer as accountkit’s mayRemove, for every actor, target and team tried', () => {
  const teams = [
    [],
    [m('a1', 'admin')],
    [m('a1', 'admin'), m('s1', 'staff')],
    [m('a1', 'admin'), m('a2', 'admin')],
    [m('a1', 'admin'), m('a2', 'admin'), m('s1', 'staff'), m('s2', 'staff')],
    [m('s1', 'staff'), m('s2', 'staff')],
  ];
  const actors = ['a1', 'a2', 's1', 'stranger'].flatMap((userId) =>
    ['admin', 'staff', 'user', null, undefined, 'ADMIN'].map((role) => ({ userId, role })),
  );
  let compared = 0;
  for (const team of teams)
    for (const actor of actors)
      for (const target of [...team, m('gone', 'admin'), m('gone', 'staff')]) {
        assert.equal(
          mayRemove(actor, target, team),
          accountMayRemove(actor, target, team),
          JSON.stringify({ actor, target, team }),
        );
        compared++;
      }
  assert.ok(compared > 300, `${compared} cases`);
});

test('the access history knows the actions accountkit records', () => {
  assert.deepEqual([...ACCESS_ACTIONS], [...ADMIN_ACTIONS]);
});

test('an account is shown by its name, else an address mail reaches, else nothing', () => {
  assert.equal(accountName({ name: 'Anna', email: 'a@example.org' }), 'Anna');
  assert.equal(accountName({ name: '  ', email: 'a@example.org' }), 'a@example.org');
  assert.equal(accountName({ name: null, email: 'u3@orangecat.invalid' }), null);
  assert.equal(accountName({}), null);
});
