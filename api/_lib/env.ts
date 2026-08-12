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

export const config = {
  cursorApiKey: () => required('CURSOR_API_KEY'),
  supabaseUrl: () => required('SUPABASE_URL'),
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
