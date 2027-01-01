/* Contract: keep local records out of sync requests, including their credentials. */
import { sort } from './profile-data.js';

export function migrate(settings) {
    if (settings.selective) return settings;
    settings.selective = true;
    // Old clients queued every edit even when signed out. Preserve known vault
    // records, but require opt-in for unconfirmed changes made while signed out.
    for (const [collection, queue] of [['profiles', 'pending'], ['sshKeys', 'pendingKeys']]) {
        for (const record of settings[collection]) {
            record.sync = !!settings.server && (!!settings.token || !settings[queue][record.id]);
            if (!record.sync) delete settings[queue][record.id];
        }
    }
    if (!settings.server) {
        settings.pending = {};
        settings.pendingKeys = {};
    }
    return settings;
}

export function detach(settings) {
    // A different server must never inherit credentials or deletes from the old one.
    for (const record of [...settings.profiles, ...settings.sshKeys]) record.sync = false;
    settings.pending = {};
    settings.pendingKeys = {};
}

export function edit(settings, collection, id, current, record) {
    const profile = collection === 'profiles';
    const queue = profile ? settings.pending : settings.pendingKeys;
    if (!record) {
        if (current?.sync) queue[id] = null;
        return [id, null];
    }
    const sync = profile ? record.sync ?? current?.sync ?? false : !!current?.sync;
    if (sync) {
        if (!current?.sync && !settings.token) throw new Error('Sign in to enable vault sync.');
        const { sync: ignored, ...wire } = record;
        queue[id] = wire;
        if (profile && record.keyId) {
            const key = settings.sshKeys.find((key) => key.id === record.keyId);
            if (!key.sync) {
                const { sync: local, ...credential } = key;
                settings.pendingKeys[key.id] = credential;
                settings.sshKeys = settings.sshKeys.map((item) => item === key ? { ...key, sync: true } : item);
            }
        }
    } else if (current?.sync) {
        // Keep the original and any previously queued edit intact.
        if (settings.profiles.length >= 100) throw new Error('Make space for a local copy first.');
        id = crypto.randomUUID();
    }
    return [id, { ...record, id, sync }];
}

export function combine(settings, profiles, keys) {
    const local = settings.profiles.filter((profile) => !profile.sync);
    const used = new Set(local.map((profile) => profile.keyId));
    const remoteIds = new Set(profiles.map((profile) => profile.id));
    const keyIds = new Set(keys.map((key) => key.id));
    const localKeys = [];
    for (const key of settings.sshKeys) {
        if (key.sync && (!used.has(key.id) || keyIds.has(key.id))) continue;
        // Imported backups may carry IDs that already exist on the server.
        const id = keyIds.has(key.id) ? crypto.randomUUID() : key.id;
        if (id !== key.id) {
            local.forEach((profile, index) => {
                if (profile.keyId === key.id) local[index] = { ...profile, keyId: id };
            });
        }
        localKeys.push({ ...key, id, sync: false });
    }
    const synced = (record) => ({ ...record, sync: true });
    return {
        profiles: sort([...profiles.map(synced), ...local.map((profile) =>
            remoteIds.has(profile.id) ? { ...profile, id: crypto.randomUUID() } : profile)]),
        sshKeys: sort([...keys.map(synced), ...localKeys]),
    };
}
