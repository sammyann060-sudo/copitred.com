-- Store an auditable record of the exact public policy versions accepted at signup.
CREATE TABLE IF NOT EXISTS public.legal_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  terms_version TEXT NOT NULL,
  risk_disclosure_version TEXT NOT NULL,
  privacy_notice_version TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT legal_acceptances_versions_nonempty CHECK (
    length(trim(terms_version)) > 0
    AND length(trim(risk_disclosure_version)) > 0
    AND length(trim(privacy_notice_version)) > 0
  ),
  CONSTRAINT legal_acceptances_versions_unique UNIQUE (
    user_id, terms_version, risk_disclosure_version, privacy_notice_version
  )
);

CREATE INDEX IF NOT EXISTS legal_acceptances_user_accepted_at_idx
  ON public.legal_acceptances(user_id, accepted_at DESC);

ALTER TABLE public.legal_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.legal_acceptances FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.legal_acceptances TO service_role;
