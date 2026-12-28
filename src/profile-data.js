/* Contract: deterministic profile merging, HTTPS sync origins and named-key resolution. */

export const sort = (profiles) =>
    profiles.sort((a, b) => a.name.localeCompare(b.name));

export function merge(remote, pending) {
    const map = new Map(remote.map((profile) => [profile.id, profile]));
    for (const [id, profile] of Object.entries(pending)) {
        if (profile) map.set(id, profile);
        else map.delete(id);
    }
    return sort([...map.values()]);
}

export function syncOrigin(value) {
    const address = new URL(value);
    const local =
        address.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(address.hostname);
    if (
        (!local && address.protocol !== 'https:') ||
        address.username ||
        address.password ||
        address.pathname !== '/' ||
        address.search ||
        address.hash
    ) {
        throw new Error('Enter the HTTPS origin of your sync server.');
    }
    return address.origin;
}

/** The profile with its named SSH key's secret filled in (`missingKey` when the key is gone). */
export function resolveSshKey(profile, sshKeys) {
    if (!profile?.keyId) return profile;
    const key = sshKeys.find(({ id }) => id === profile.keyId);
    return key
        ? { ...profile, secret: key.secret, passphrase: key.passphrase }
        : { ...profile, missingKey: true };
}
