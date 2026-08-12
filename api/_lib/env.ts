/**
 * Server-only configuration. Nothing here is prefixed VITE_, and nothing here may
 * be imported from `src/` — anything Vite can see, Vite compiles into the bundle,
 * and two of these keys can write to production.
 */

export function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new ConfigError(`Missing required env var ${name}`)
  return value
}

export function optional(name: string): string | undefined {
  return process.env[name] || undefined
}

/**
 * Separate from the errors an agent run can produce, because this one is always
 * the deploy's fault and never the agent's — it maps to a 500, not to a run row
 * marked failed.
 */
export class ConfigError extends Error {}

/**
 * supabase-js appends `/auth/v1`, `/rest/v1` and friends to whatever it is given, so
 * a base that already carries one of those suffixes silently routes every auth call
 * into PostgREST, which answers PGRST125 "Invalid path specified in request URL" —
 * surfaced to the browser as a 401 that looks like a bad session rather than a bad
 * env var. Normalising here is cheaper than debugging that a second time.
 */
function projectUrl(name: string): string {
  return required(name)
    .trim()
    .replace(/\/(auth|rest|storage|realtime|functions|graphql)\/v1\/?$/, '')
    .replace(/\/+$/, '')
}

export const config = {
  cursorApiKey: () => required('CURSOR_API_KEY'),
  supabaseUrl: () => projectUrl('SUPABASE_URL'),
  supabaseServiceKey: () => required('SUPABASE_SERVICE_ROLE_KEY'),
  supabaseAnonKey: () => required('SUPABASE_ANON_KEY'),
  githubToken: () => required('GITHUB_TOKEN'),
  repoUrl: () => process.env.AGENT_REPO_URL || 'https://github.com/willy5xx/bb-connect-tracker',
  repoRef: () => process.env.AGENT_REPO_REF || 'main',
  /**
   * The orchestrator's model. It routes and reviews rather than writing most of the
   * diff, so it wants judgement over speed. Validated against GET /v1/models at
   * launch, because a wrong id here fails the whole run for a typo.
   */
  orchestratorModel: () => process.env.AGENT_ORCHESTRATOR_MODEL || 'claude-opus-5',
  /** Credentials for the browser-qa subagent's headless sign-in. Never the service key. */
  qaEmail: () => optional('BBCT_QA_EMAIL'),
  qaPassword: () => optional('BBCT_QA_PASSWORD'),
  cronSecret: () => optional('CRON_SECRET')
}
