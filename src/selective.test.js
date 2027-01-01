import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combine, detach, edit, migrate } from './selective.js';

const profile = { id: 'p', name: 'Server', keyId: 'k' };
const key = { id: 'k', name: 'Deploy', secret: 'fixture' };
const fresh = () => ({ profiles: [{ ...profile }], sshKeys: [{ ...key }], pending: { p: profile }, pendingKeys: { k: key } });

test('a legacy offline vault cannot upload its old queue on first sign-in', () => {
    const settings = migrate(fresh());
    assert.equal(settings.profiles[0].sync, false);
    assert.deepEqual(settings.pending, {});
    assert.deepEqual(settings.pendingKeys, {});
    assert.throws(() => edit(settings, 'profiles', 'p', settings.profiles[0], { ...profile, sync: true }), /Sign in/);
    edit(settings, 'profiles', 'p', settings.profiles[0], null);
    assert.deepEqual(settings.pending, {});
});

test('opt-in includes only the referenced key, and disabling preserves the original', () => {
    const settings = migrate(fresh());
    settings.token = 'fixture';
    edit(settings, 'sshKeys', 'other', undefined, { ...key, id: 'other' });
    const [, synced] = edit(settings, 'profiles', 'p', settings.profiles[0], { ...profile, sync: true });
    assert.deepEqual(settings.pendingKeys, { k: key });
    const [id, copy] = edit(settings, 'profiles', 'p', synced, { ...profile, sync: false, name: 'Copy' });
    assert.notEqual(id, 'p');
    assert.equal(copy.sync, false);
    assert.deepEqual(settings.pending, { p: profile });
    settings.profiles = [synced, copy];
    edit(settings, 'profiles', 'p', synced, null);
    assert.deepEqual(settings.pending, { p: null });
    const next = combine(settings, [], []);
    assert.deepEqual(next.profiles, [copy]);
    assert.deepEqual(next.sshKeys, [{ ...key, sync: false }]);
});

test('server changes discard pending uploads and ID collisions preserve both credentials', () => {
    const settings = migrate({ ...fresh(), server: 'https://old.test', token: 'fixture' });
    assert.equal(settings.profiles[0].sync, true);
    detach(settings);
    assert.deepEqual(settings.pending, {});
    assert.deepEqual(settings.pendingKeys, {});
    const next = combine(settings, [profile], [{ ...key, secret: 'other' }]);
    assert.equal(next.profiles.length, 2);
    const local = next.profiles.find((item) => !item.sync);
    assert.notEqual(local.id, profile.id);
    assert.notEqual(local.keyId, key.id);
    assert.equal(next.sshKeys.find(({ id }) => id === local.keyId).secret, key.secret);
});
