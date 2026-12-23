type Env = Record<string, string | undefined>
// The app's tsconfig has no Node types.
export const runnerEnv: Env = (globalThis as { process?: { env: Env } }).process?.env ?? {}

/**
 * The states the slow data tests build. `npm run test:changed` sets TEST_STATES=CO,MD after a state-file
 * change. Unset, or under `npm test` (the ship and push gate), every state is built.
 */
export function selectStates(all: readonly string[], env: Env = runnerEnv): string[] {
  const filter = env.TEST_STATES
  if (!filter || env.npm_lifecycle_event === 'test') return [...all]
  const wanted = filter.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
  const unknown = wanted.filter((s) => !all.includes(s))
  if (!wanted.length || unknown.length)
    throw new Error(`TEST_STATES="${filter}" names ${unknown.length ? `unknown state(s) ${unknown.join(', ')}` : 'no state'}`)
  return all.filter((s) => wanted.includes(s))
}
