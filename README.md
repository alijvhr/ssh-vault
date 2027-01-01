# @alijvhr/ssh-vault

The SSH vault shared by [ControlNow](https://github.com/alijvhr/ControlNow) and [CodeNow](https://github.com/alijvhr/CodeNow). Plain ES modules, no dependencies.

- Server profiles (`{ id, name, host, port, username, fingerprint, auth, secret, passphrase?, keyId?, persistent }`) and named SSH keys (`{ id, name, secret, passphrase? }`), encrypted in IndexedDB under a non-extractable AES-GCM key. Works without an account.
- Two-way sync with a ControlNow sync server (`backend/` of ControlNow): sign in with its HTTPS origin and the vault password; local changes are queued, replayed on top of the server's copy (retrying on a revision conflict) and other devices' changes are pulled. Every app signed in to the same server sees the same servers and keys.
- Tabs of one app share changes through a `BroadcastChannel` and a Web Lock.

## Use

Mount it as a git submodule at `packages/vault` and depend on it with `"@alijvhr/ssh-vault": "file:packages/vault"`.

```js
import { createVault, resolveSshKey } from '@alijvhr/ssh-vault';

// Each app keeps its own database name, so data saved before the package existed stays readable.
const vault = createVault({ database: 'codenow', channel: 'codenow-vault' });
vault.events.addEventListener('change', ({ detail }) => {
    // detail: { profiles, sshKeys, status: 'Local only' | 'Synced' | 'Sync paused' | …, signedIn }
});
const server = await vault.initialize();     // the last sync server, '' if none
vault.refresh();                             // pull and push now
await vault.changeProfile(id, profile);      // null deletes; same for changeSshKey(id, key)
await vault.signIn('https://vault.example.com', password);
await vault.signOut();
const usable = resolveSshKey(profile, sshKeys); // fills in a named key's secret
```

The sync server accepts requests only from the origins it is configured for (the Tauri app origins by default), validates every profile and allows 100 profiles and 50 keys.

## Tests

`npm test`

## Selective sync

Pass `selective: true` to `createVault` to keep new profiles and named keys local until a signed-in user saves a profile with `sync: true`. Its referenced key then syncs too. Changing a synced profile to `sync: false` saves a local copy with a fresh ID and leaves the synced record intact. Deleting a synced profile queues its removal from the vault. Switching to a different server keeps existing records local. Without this option the vault continues syncing all records.
