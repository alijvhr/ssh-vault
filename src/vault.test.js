import assert from 'node:assert/strict';
import { test } from 'node:test';
// An open BroadcastChannel would keep Node running; the browser apps have one per vault.
globalThis.BroadcastChannel = undefined;
const { createVault } = await import('./vault.js');

test('each app gets its own vault and nothing opens storage before it is used', () => {
    const vault = createVault({ database: 'test-vault', channel: 'test-vault' });
    for (const name of ['initialize', 'refresh', 'changeProfile', 'changeSshKey', 'signIn', 'signOut', 'sealText', 'openText', 'deviceId']) {
        assert.equal(typeof vault[name], 'function', name);
    }
    assert.ok(vault.events instanceof EventTarget);
    assert.notEqual(createVault({ database: 'other', channel: 'other' }).events, vault.events);
});
