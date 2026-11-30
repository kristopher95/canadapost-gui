# Backup handling

New backups use `.cpcrbackup`, scrypt (`N=32768`, `r=8`, `p=1`) and AES-256-GCM with a random 16-byte salt and 12-byte nonce. The versioned header is authenticated, and the decrypted ZIP is checked by SHA-256 plus entry, path, size and compression-ratio limits before restore. Passwords are never persisted and cannot be recovered.

Restore validates authentication, archive structure, the SQLite header and `PRAGMA integrity_check`, preserves rollback copies, and rebases evidence paths. A legacy ZIP can still be restored for migration, but the application presents a strong unencrypted/untrusted warning. Keep backups in protected storage, transfer them only through approved channels, test restore periodically using synthetic or authorized data, and destroy expired copies according to the retention policy.


Optional scheduled backups are disabled by default and run only while the app is open and idle. A session password of at least 12 characters, local destination and retention count (1–365) are required. On restart, re-enter the password; it is never stored in schedule files or credentials. A locked due schedule records an error and waits for its next interval; it never falls back to plaintext. Choose a consistent password for a backup series and keep prior passwords if it changes.

Scheduled creation authenticates/decrypts the new archive, validates archive limits and SQLite integrity in a private temporary directory, cleans the verification copy, then prunes only that account's matching managed filenames. It leaves unrelated files alone. Another account's or unbound backup cannot silently overwrite a bound profile. For unbound historical backups, first restore in an empty unbound profile and verify ownership before operations. External backups remain separate copies after application privacy deletion. Retention uses a truncated account hash in managed filenames; it is an identifier, not anonymization.
