# Workspace notes

- Keep the deployment stack aligned with Vercel + Supabase.
- After completing requested repository edits, commit and push them to the configured GitHub remote unless the user explicitly asks not to.
- Avoid rewriting published git history when pushing changes to the shared GitHub repository.
- Prefer idempotent database migrations so the schema can be applied safely in Supabase.
