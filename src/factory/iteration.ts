// The public demo has one explicitly authorized first migration and an
// optional, separately authorized continuation. The browser cannot choose
// this limit or supply the factory state.
export const MAX_MIGRATIONS = 5;
export const CONTINUATION_TIMEOUT = "2m";
