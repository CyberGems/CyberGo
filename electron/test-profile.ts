import path from "path";

/**
 * The test profile named by `CYBERGO_USER_DATA_DIR`, or `None` when it is unset,
 * blank or not absolute.
 *
 * The desktop end-to-end test needs its own throwaway profile: the app writes a
 * SQLite database, backups and settings under `userData`, and a run must never
 * touch the maintainer's data. `CYBERGO_VERIFY` could not be reused for that
 * because it points at one fixed folder in the temp directory, so two runs
 * would share state.
 */
export function userDataOverride(): string | null {
  const value = process.env.CYBERGO_USER_DATA_DIR;
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Rootedness is checked on the raw value: resolving it would turn a relative
  // path into an absolute one and silently accept it.
  if (!path.isAbsolute(trimmed)) return null;
  return trimmed;
}
