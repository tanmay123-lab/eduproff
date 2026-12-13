-- ==============================================================================
-- Comprehensive Security Remediation Migration
-- Note: Do NOT deploy until the canonical production Supabase project ref
--       (wvkdgckgylgadailwnte vs whmugoeeqpcefazonuhk) is explicitly confirmed.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Re-enable RLS on public.rate_limits (remediates 20260210083858 regression)
--    and lock down increment_rate_limit RPC execution to service_role only.
-- ------------------------------------------------------------------------------
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE EXECUTE ON FUNCTION public.increment_rate_limit(TEXT, BIGINT, INT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_rate_limit(TEXT, BIGINT, INT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_rate_limit(TEXT, BIGINT, INT) TO service_role;

-- ------------------------------------------------------------------------------
-- 2. Email Verification Helper (Scoped to caller / service_role)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_email_verified(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (_user_id = auth.uid() OR auth.role() = 'service_role')
    AND COALESCE(
      (SELECT email_confirmed_at IS NOT NULL FROM auth.users WHERE id = _user_id),
      false
    );
$$;

REVOKE EXECUTE ON FUNCTION public.is_email_verified(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_email_verified(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_email_verified(UUID) TO authenticated, service_role;

-- Restrict mark_message_as_read RPC and require verified email on message sends
REVOKE EXECUTE ON FUNCTION public.mark_message_as_read(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.mark_message_as_read(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.mark_message_as_read(UUID) TO authenticated;

DROP POLICY IF EXISTS "Users can send messages" ON public.messages;
CREATE POLICY "Users can send messages"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND public.is_email_verified(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles WHERE user_id = recipient_id
    )
  );

-- ------------------------------------------------------------------------------
-- 3. Secure Role Assignment, Deterministic Role Resolution & Role Requests
-- ------------------------------------------------------------------------------
-- Enforce lowest-privilege 'candidate' role on all public signups regardless of metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role)
  SELECT NEW.id, 'candidate'::public.app_role
  WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = NEW.id AND role = 'candidate'::public.app_role
  );

  INSERT INTO public.profiles (user_id, full_name)
  SELECT NEW.id, left(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), 200)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = NEW.id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_role ON auth.users;
CREATE TRIGGER on_auth_user_created_role
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_role();

-- Deterministic highest-precedence role lookup, scoped strictly to caller, admin, or service_role
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role
  FROM public.user_roles
  WHERE user_id = _user_id
    AND (
      _user_id = auth.uid()
      OR auth.role() = 'service_role'
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
    )
  ORDER BY CASE role
    WHEN 'admin'::public.app_role THEN 1
    WHEN 'institution'::public.app_role THEN 2
    WHEN 'recruiter'::public.app_role THEN 3
    ELSE 4
  END
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_user_role(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_user_role(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_user_role(UUID) TO authenticated, service_role;

-- Prevent non-service-role modifications on public.user_roles via trigger defense-in-depth
CREATE OR REPLACE FUNCTION public.protect_user_roles_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: user_roles can only be modified by privileged server workflows.';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_roles_mutations ON public.user_roles;
CREATE TRIGGER trg_protect_user_roles_mutations
  BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_roles_mutations();

-- Allow admins to inspect roles, profiles, certificates, and storage files (read-only; mutations via Edge Function)
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Admins can view all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Admins can view all certificates" ON public.certificates;
CREATE POLICY "Admins can view all certificates"
ON public.certificates
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Admins can view all issued certificates" ON public.issued_certificates;
CREATE POLICY "Admins can view all issued certificates"
ON public.issued_certificates
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Admins can view all certificate files" ON storage.objects;
CREATE POLICY "Admins can view all certificate files"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'certificates'
  AND public.has_role(auth.uid(), 'admin'::public.app_role)
);

-- Allow admins to inspect roles (in addition to users viewing their own role)
DROP POLICY IF EXISTS "Allow public read/write user_roles" ON public.user_roles;
DROP POLICY IF EXISTS "Users can insert own role" ON public.user_roles;
DROP POLICY IF EXISTS "Users can update own role" ON public.user_roles;
DROP POLICY IF EXISTS "Users can view own role" ON public.user_roles;
CREATE POLICY "Users can view own role"
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
);

-- Preserve admin_audit_logs even if a former admin account is deleted
ALTER TABLE public.admin_audit_logs
  ALTER COLUMN admin_id DROP NOT NULL;

ALTER TABLE public.admin_audit_logs
  DROP CONSTRAINT IF EXISTS admin_audit_logs_admin_id_fkey;

ALTER TABLE public.admin_audit_logs
  ADD CONSTRAINT admin_audit_logs_admin_id_fkey
  FOREIGN KEY (admin_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- Verification requests for elevated roles (recruiter / institution)
CREATE TABLE IF NOT EXISTS public.role_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requested_role public.app_role NOT NULL CHECK (requested_role IN ('recruiter'::public.app_role, 'institution'::public.app_role)),
  organization_name TEXT NOT NULL CHECK (char_length(trim(organization_name)) BETWEEN 2 AND 200),
  official_email TEXT CHECK (official_email IS NULL OR char_length(trim(official_email)) <= 254),
  justification TEXT NOT NULL CHECK (char_length(trim(justification)) BETWEEN 10 AND 1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMP WITH TIME ZONE,
  review_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_role_requests_one_pending_per_user
  ON public.role_requests(user_id)
  WHERE status = 'pending';

ALTER TABLE public.role_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own role requests" ON public.role_requests;
CREATE POLICY "Users can view own role requests"
ON public.role_requests
FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
);

DROP POLICY IF EXISTS "Verified candidates can submit role requests" ON public.role_requests;
CREATE POLICY "Verified candidates can submit role requests"
ON public.role_requests
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND public.is_email_verified(auth.uid())
  AND status = 'pending'
  AND reviewed_by IS NULL
  AND reviewed_at IS NULL
  AND review_notes IS NULL
);

DROP TRIGGER IF EXISTS update_role_requests_updated_at ON public.role_requests;
CREATE TRIGGER update_role_requests_updated_at
  BEFORE UPDATE ON public.role_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 4. Issued Certificates Hardening (Identity Binding, Hash & Revocation)
-- ------------------------------------------------------------------------------
ALTER TABLE public.issued_certificates
  ADD COLUMN IF NOT EXISTS recipient_email_hash TEXT,
  ADD COLUMN IF NOT EXISTS document_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS expires_at DATE,
  ADD COLUMN IF NOT EXISTS revocation_reason TEXT;

-- Replace silent hard DELETE with auditable revocation by issuing institution
DROP POLICY IF EXISTS "Institutions can delete own certificates" ON public.issued_certificates;

DROP POLICY IF EXISTS "Institutions can insert certificates" ON public.issued_certificates;
CREATE POLICY "Institutions can insert certificates"
ON public.issued_certificates
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = institution_id
  AND public.has_role(auth.uid(), 'institution'::public.app_role)
  AND public.is_email_verified(auth.uid())
);

DROP POLICY IF EXISTS "Institutions can view own certificates" ON public.issued_certificates;
CREATE POLICY "Institutions can view own certificates"
ON public.issued_certificates
FOR SELECT
TO authenticated
USING (
  auth.uid() = institution_id
  AND public.has_role(auth.uid(), 'institution'::public.app_role)
);

DROP POLICY IF EXISTS "Institutions can revoke own certificates" ON public.issued_certificates;
CREATE POLICY "Institutions can revoke own certificates"
ON public.issued_certificates
FOR UPDATE
TO authenticated
USING (
  auth.uid() = institution_id
  AND public.has_role(auth.uid(), 'institution'::public.app_role)
  AND public.is_email_verified(auth.uid())
)
WITH CHECK (
  auth.uid() = institution_id
  AND public.has_role(auth.uid(), 'institution'::public.app_role)
  AND public.is_email_verified(auth.uid())
);

CREATE OR REPLACE FUNCTION public.protect_issued_certificate_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    IF NEW.certificate_id IS DISTINCT FROM OLD.certificate_id
       OR NEW.student_name IS DISTINCT FROM OLD.student_name
       OR NEW.course_name IS DISTINCT FROM OLD.course_name
       OR NEW.institution_id IS DISTINCT FROM OLD.institution_id
       OR NEW.issue_date IS DISTINCT FROM OLD.issue_date
       OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
       OR NEW.recipient_email_hash IS DISTINCT FROM OLD.recipient_email_hash
       OR NEW.document_sha256 IS DISTINCT FROM OLD.document_sha256
       OR NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
      RAISE EXCEPTION 'Issued certificate core fields are immutable; only revocation is permitted.';
    END IF;
    IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL THEN
      RAISE EXCEPTION 'A revoked certificate cannot be un-revoked.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_issued_certificate_immutability ON public.issued_certificates;
CREATE TRIGGER trg_protect_issued_certificate_immutability
  BEFORE UPDATE ON public.issued_certificates
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_issued_certificate_immutability();

-- ------------------------------------------------------------------------------
-- 5. Certificates Hardening (Anti-Tampering, Anti-Reuse, URL Safety)
-- ------------------------------------------------------------------------------
ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS certificate_code TEXT,
  ADD COLUMN IF NOT EXISTS file_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS trust_score INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS ai_evidence JSONB DEFAULT '{}'::jsonb;

ALTER TABLE public.certificates
  DROP CONSTRAINT IF EXISTS certificates_verification_status_check;

ALTER TABLE public.certificates
  ADD CONSTRAINT certificates_verification_status_check
  CHECK (verification_status IN ('pending', 'verified', 'inconclusive', 'failed', 'invalid', 'revoked'));

ALTER TABLE public.certificates
  DROP CONSTRAINT IF EXISTS certificates_trust_score_check;

ALTER TABLE public.certificates
  ADD CONSTRAINT certificates_trust_score_check
  CHECK (trust_score BETWEEN 0 AND 100);

-- Prevent cross-student reuse of an already verified institutional certificate code
CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_unique_verified_code
  ON public.certificates (lower(certificate_code))
  WHERE verification_status = 'verified' AND certificate_code IS NOT NULL;

-- Drop duplicate legacy verification trigger and unify protection
DROP TRIGGER IF EXISTS trg_protect_certificate_verification ON public.certificates;

CREATE OR REPLACE FUNCTION public.protect_certificate_verification_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    IF (OLD.verification_status IS DISTINCT FROM NEW.verification_status)
       OR (OLD.verification_message IS DISTINCT FROM NEW.verification_message)
       OR (OLD.trust_score IS DISTINCT FROM NEW.trust_score)
       OR (OLD.verified_at IS DISTINCT FROM NEW.verified_at)
       OR (OLD.ai_evidence IS DISTINCT FROM NEW.ai_evidence) THEN
      RAISE EXCEPTION 'Unauthorized: verification results can only be modified by the verification service.';
    END IF;

    IF OLD.user_id IS DISTINCT FROM NEW.user_id
       OR OLD.id IS DISTINCT FROM NEW.id
       OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN
      RAISE EXCEPTION 'Unauthorized: immutable certificate identity columns cannot be altered.';
    END IF;

    -- Once a certificate leaves pending state, lock its claimed metadata and file hash
    IF OLD.verification_status <> 'pending' THEN
      IF (OLD.title IS DISTINCT FROM NEW.title)
         OR (OLD.issuer IS DISTINCT FROM NEW.issuer)
         OR (OLD.issue_date IS DISTINCT FROM NEW.issue_date)
         OR (OLD.certificate_code IS DISTINCT FROM NEW.certificate_code)
         OR (OLD.file_sha256 IS DISTINCT FROM NEW.file_sha256)
         OR (OLD.certificate_url IS DISTINCT FROM NEW.certificate_url) THEN
        RAISE EXCEPTION 'Unauthorized: verified or finalized certificate metadata and document cannot be modified.';
      END IF;
    END IF;

    -- Prevent setting arbitrary external or javascript:/data: URLs in certificate_url
    IF NEW.certificate_url IS NOT NULL THEN
      IF NEW.certificate_url !~ ('^' || OLD.user_id::text || '/[0-9a-fA-F-]{36}\.(pdf|png|jpe?g)$') THEN
        RAISE EXCEPTION 'Invalid certificate_url storage path.';
      END IF;
      IF OLD.certificate_url IS NOT NULL AND OLD.certificate_url IS DISTINCT FROM NEW.certificate_url THEN
        RAISE EXCEPTION 'certificate_url cannot be reassigned after upload.';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_certificate_verification_status ON public.certificates;
CREATE TRIGGER trg_protect_certificate_verification_status
  BEFORE UPDATE ON public.certificates
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_certificate_verification_status();

-- Require email verification for certificate mutations
DROP POLICY IF EXISTS "Users can insert own certificates" ON public.certificates;
CREATE POLICY "Users can insert own certificates"
ON public.certificates
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND public.is_email_verified(auth.uid())
  AND verification_status = 'pending'
  AND trust_score = 0
  AND verified_at IS NULL
  AND (
    certificate_url IS NULL
    OR certificate_url ~ ('^' || auth.uid()::text || '/[0-9a-fA-F-]{36}\.(pdf|png|jpe?g)$')
  )
);

DROP POLICY IF EXISTS "Users can update own certificates" ON public.certificates;
CREATE POLICY "Users can update own certificates"
ON public.certificates
FOR UPDATE
TO authenticated
USING (
  auth.uid() = user_id
  AND public.is_email_verified(auth.uid())
)
WITH CHECK (
  auth.uid() = user_id
  AND public.is_email_verified(auth.uid())
);

DROP POLICY IF EXISTS "Users can delete own certificates" ON public.certificates;
CREATE POLICY "Users can delete own certificates"
ON public.certificates
FOR DELETE
TO authenticated
USING (
  auth.uid() = user_id
  AND public.is_email_verified(auth.uid())
);

-- Protect profile created_at column and enforce explicit WITH CHECK
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.protect_profile_system_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    IF OLD.user_id IS DISTINCT FROM NEW.user_id
       OR OLD.id IS DISTINCT FROM NEW.id
       OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN
      RAISE EXCEPTION 'Cannot alter profile identity or creation timestamp.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 6. Candidate Privacy, Consent, Scoped Share Links & Audit Trail (DPDP Act)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.candidate_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  certificate_id UUID NOT NULL REFERENCES public.certificates(id) ON DELETE CASCADE,
  recruiter_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('specific_recruiter', 'verified_recruiters')),
  purpose TEXT NOT NULL DEFAULT 'credential_verification' CHECK (char_length(trim(purpose)) BETWEEN 3 AND 200),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '30 days'),
  revoked_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT chk_consent_recruiter_scope CHECK (
    (scope = 'specific_recruiter' AND recruiter_id IS NOT NULL)
    OR (scope = 'verified_recruiters' AND recruiter_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_candidate_consents_candidate ON public.candidate_consents(candidate_id);
CREATE INDEX IF NOT EXISTS idx_candidate_consents_certificate ON public.candidate_consents(certificate_id);
CREATE INDEX IF NOT EXISTS idx_candidate_consents_active ON public.candidate_consents(revoked_at, expires_at);

ALTER TABLE public.candidate_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Candidates can manage own consents" ON public.candidate_consents;
DROP POLICY IF EXISTS "Candidates can view own consents" ON public.candidate_consents;
CREATE POLICY "Candidates can view own consents"
ON public.candidate_consents
FOR SELECT
TO authenticated
USING (auth.uid() = candidate_id);

DROP POLICY IF EXISTS "Verified candidates can grant consent" ON public.candidate_consents;
CREATE POLICY "Verified candidates can grant consent"
ON public.candidate_consents
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = candidate_id
  AND public.is_email_verified(auth.uid())
  AND revoked_at IS NULL
  AND expires_at > now()
  AND EXISTS (
    SELECT 1 FROM public.certificates c
    WHERE c.id = certificate_id AND c.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Verified candidates can revoke own consent" ON public.candidate_consents;
CREATE POLICY "Verified candidates can revoke own consent"
ON public.candidate_consents
FOR UPDATE
TO authenticated
USING (
  auth.uid() = candidate_id
  AND public.is_email_verified(auth.uid())
)
WITH CHECK (
  auth.uid() = candidate_id
  AND public.is_email_verified(auth.uid())
);

DROP POLICY IF EXISTS "Recruiters can view active consents granted to them" ON public.candidate_consents;
CREATE POLICY "Recruiters can view active consents granted to them"
ON public.candidate_consents
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'recruiter'::public.app_role)
  AND public.is_email_verified(auth.uid())
  AND revoked_at IS NULL
  AND expires_at > now()
  AND (recruiter_id = auth.uid() OR scope = 'verified_recruiters')
);

CREATE OR REPLACE FUNCTION public.protect_consent_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.candidate_id IS DISTINCT FROM OLD.candidate_id
       OR NEW.certificate_id IS DISTINCT FROM OLD.certificate_id
       OR NEW.recruiter_id IS DISTINCT FROM OLD.recruiter_id
       OR NEW.scope IS DISTINCT FROM OLD.scope
       OR NEW.purpose IS DISTINCT FROM OLD.purpose
       OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Consent metadata is immutable; only revocation is permitted.';
    END IF;
    IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
      RAISE EXCEPTION 'A revoked consent cannot be altered or un-revoked.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_consent_immutability ON public.candidate_consents;
CREATE TRIGGER trg_protect_consent_immutability
  BEFORE UPDATE ON public.candidate_consents
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_consent_immutability();

CREATE TABLE IF NOT EXISTS public.verification_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  certificate_id UUID NOT NULL REFERENCES public.certificates(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '7 days'),
  revoked_at TIMESTAMP WITH TIME ZONE,
  max_views INTEGER CHECK (max_views IS NULL OR max_views > 0),
  view_count INTEGER NOT NULL DEFAULT 0,
  last_accessed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_verification_shares_candidate ON public.verification_shares(candidate_id);

ALTER TABLE public.verification_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Candidates can view own verification shares" ON public.verification_shares;
CREATE POLICY "Candidates can view own verification shares"
ON public.verification_shares
FOR SELECT
TO authenticated
USING (auth.uid() = candidate_id);

DROP POLICY IF EXISTS "Verified candidates can create verification shares" ON public.verification_shares;
CREATE POLICY "Verified candidates can create verification shares"
ON public.verification_shares
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = candidate_id
  AND public.is_email_verified(auth.uid())
  AND revoked_at IS NULL
  AND expires_at > now()
  AND view_count = 0
  AND EXISTS (
    SELECT 1 FROM public.certificates c
    WHERE c.id = certificate_id AND c.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Verified candidates can revoke own verification shares" ON public.verification_shares;
CREATE POLICY "Verified candidates can revoke own verification shares"
ON public.verification_shares
FOR UPDATE
TO authenticated
USING (
  auth.uid() = candidate_id
  AND public.is_email_verified(auth.uid())
)
WITH CHECK (
  auth.uid() = candidate_id
  AND public.is_email_verified(auth.uid())
);

CREATE OR REPLACE FUNCTION public.protect_share_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.candidate_id IS DISTINCT FROM OLD.candidate_id
       OR NEW.certificate_id IS DISTINCT FROM OLD.certificate_id
       OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
       OR NEW.token_prefix IS DISTINCT FROM OLD.token_prefix
       OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
       OR NEW.max_views IS DISTINCT FROM OLD.max_views
       OR NEW.view_count IS DISTINCT FROM OLD.view_count
       OR NEW.last_accessed_at IS DISTINCT FROM OLD.last_accessed_at
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Share parameters are immutable; only revocation is permitted.';
    END IF;
    IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
      RAISE EXCEPTION 'A revoked share link cannot be un-revoked.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_share_immutability ON public.verification_shares;
CREATE TRIGGER trg_protect_share_immutability
  BEFORE UPDATE ON public.verification_shares
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_share_immutability();

-- Atomic share consumption RPC (eliminates max_views race condition)
CREATE OR REPLACE FUNCTION public.consume_verification_share(
  p_token_hash TEXT,
  p_ip_hash TEXT
)
RETURNS TABLE (
  found BOOLEAN,
  certificate_id UUID,
  title TEXT,
  issuer TEXT,
  status TEXT,
  issue_date DATE,
  verified_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_share public.verification_shares%ROWTYPE;
  v_cert public.certificates%ROWTYPE;
BEGIN
  UPDATE public.verification_shares
  SET view_count = view_count + 1,
      last_accessed_at = now()
  WHERE token_hash = p_token_hash
    AND revoked_at IS NULL
    AND expires_at > now()
    AND (max_views IS NULL OR view_count < max_views)
  RETURNING * INTO v_share;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::DATE, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  SELECT * INTO v_cert
  FROM public.certificates c
  WHERE c.id = v_share.certificate_id;

  IF NOT FOUND OR v_cert.verification_status <> 'verified' THEN
    RETURN QUERY SELECT false, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::DATE, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  INSERT INTO public.consent_audit_logs (candidate_id, actor_id, event_type, target_id, details)
  VALUES (
    v_share.candidate_id,
    NULL,
    'share_accessed',
    v_share.id,
    jsonb_build_object('certificate_id', v_share.certificate_id, 'ip_hash', left(COALESCE(p_ip_hash, ''), 16))
  );

  RETURN QUERY SELECT
    true,
    v_cert.id,
    v_cert.title,
    v_cert.issuer,
    v_cert.verification_status,
    v_cert.issue_date,
    COALESCE(v_cert.verified_at, v_cert.created_at);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.consume_verification_share(TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.consume_verification_share(TEXT, TEXT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_verification_share(TEXT, TEXT) TO service_role;

CREATE TABLE IF NOT EXISTS public.consent_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'consent_granted',
      'consent_revoked',
      'share_created',
      'share_revoked',
      'share_accessed',
      'recruiter_viewed'
    )
  ),
  target_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.consent_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Candidates can view own consent audit logs" ON public.consent_audit_logs;
CREATE POLICY "Candidates can view own consent audit logs"
ON public.consent_audit_logs
FOR SELECT
TO authenticated
USING (
  auth.uid() = candidate_id
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
);

-- Automatic audit logging triggers for consent & share lifecycle
CREATE OR REPLACE FUNCTION public.log_consent_lifecycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.consent_audit_logs (candidate_id, actor_id, event_type, target_id, details)
    VALUES (
      NEW.candidate_id,
      auth.uid(),
      'consent_granted',
      NEW.id,
      jsonb_build_object('certificate_id', NEW.certificate_id, 'scope', NEW.scope, 'expires_at', NEW.expires_at)
    );
  ELSIF TG_OP = 'UPDATE' AND OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL THEN
    INSERT INTO public.consent_audit_logs (candidate_id, actor_id, event_type, target_id, details)
    VALUES (
      NEW.candidate_id,
      auth.uid(),
      'consent_revoked',
      NEW.id,
      jsonb_build_object('certificate_id', NEW.certificate_id)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_consent_lifecycle ON public.candidate_consents;
CREATE TRIGGER trg_log_consent_lifecycle
  AFTER INSERT OR UPDATE ON public.candidate_consents
  FOR EACH ROW
  EXECUTE FUNCTION public.log_consent_lifecycle();

CREATE OR REPLACE FUNCTION public.log_share_lifecycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.consent_audit_logs (candidate_id, actor_id, event_type, target_id, details)
    VALUES (
      NEW.candidate_id,
      auth.uid(),
      'share_created',
      NEW.id,
      jsonb_build_object('certificate_id', NEW.certificate_id, 'expires_at', NEW.expires_at)
    );
  ELSIF TG_OP = 'UPDATE' AND OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL THEN
    INSERT INTO public.consent_audit_logs (candidate_id, actor_id, event_type, target_id, details)
    VALUES (
      NEW.candidate_id,
      auth.uid(),
      'share_revoked',
      NEW.id,
      jsonb_build_object('certificate_id', NEW.certificate_id)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_share_lifecycle ON public.verification_shares;
CREATE TRIGGER trg_log_share_lifecycle
  AFTER INSERT OR UPDATE ON public.verification_shares
  FOR EACH ROW
  EXECUTE FUNCTION public.log_share_lifecycle();

-- Propagate institutional revocation to previously verified candidate certificates & shares/consents
CREATE OR REPLACE FUNCTION public.propagate_issued_certificate_revocation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL THEN
    UPDATE public.certificates
    SET verification_status = 'revoked',
        trust_score = 0,
        verified_at = NULL,
        verification_message = COALESCE(NULLIF(trim(NEW.revocation_reason), ''), 'Revoked by issuing institution')
    WHERE lower(certificate_code) = lower(NEW.certificate_id)
      AND verification_status <> 'revoked';

    UPDATE public.candidate_consents cc
    SET revoked_at = now()
    FROM public.certificates c
    WHERE cc.certificate_id = c.id
      AND lower(c.certificate_code) = lower(NEW.certificate_id)
      AND cc.revoked_at IS NULL;

    UPDATE public.verification_shares vs
    SET revoked_at = now()
    FROM public.certificates c
    WHERE vs.certificate_id = c.id
      AND lower(c.certificate_code) = lower(NEW.certificate_id)
      AND vs.revoked_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_propagate_issued_certificate_revocation ON public.issued_certificates;
CREATE TRIGGER trg_propagate_issued_certificate_revocation
  AFTER UPDATE OF revoked_at ON public.issued_certificates
  FOR EACH ROW
  EXECUTE FUNCTION public.propagate_issued_certificate_revocation();

-- ------------------------------------------------------------------------------
-- 7. Replace Bulk Recruiter Access with Consent-Scoped RLS Policies
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Recruiters can view candidate profiles" ON public.profiles;
DROP POLICY IF EXISTS "Recruiters can view consented candidate profiles" ON public.profiles;
CREATE POLICY "Recruiters can view consented candidate profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'recruiter'::public.app_role)
  AND public.is_email_verified(auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.candidate_consents cc
    WHERE cc.candidate_id = profiles.user_id
      AND cc.revoked_at IS NULL
      AND cc.expires_at > now()
      AND (cc.recruiter_id = auth.uid() OR cc.scope = 'verified_recruiters')
  )
);

DROP POLICY IF EXISTS "Recruiters can view all uploaded certificates" ON public.certificates;
DROP POLICY IF EXISTS "Recruiters can view verified certificates" ON public.certificates;
DROP POLICY IF EXISTS "Recruiters can view consented certificates" ON public.certificates;
CREATE POLICY "Recruiters can view consented certificates"
ON public.certificates
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'recruiter'::public.app_role)
  AND public.is_email_verified(auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.candidate_consents cc
    WHERE cc.certificate_id = certificates.id
      AND cc.revoked_at IS NULL
      AND cc.expires_at > now()
      AND (cc.recruiter_id = auth.uid() OR cc.scope = 'verified_recruiters')
  )
);

-- Storage bucket policies: require verified email and exact consented path match
DROP POLICY IF EXISTS "Users can upload own certificates" ON storage.objects;
CREATE POLICY "Users can upload own certificates"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'certificates'
  AND public.is_email_verified(auth.uid())
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can update own certificates" ON storage.objects;
CREATE POLICY "Users can update own certificates"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'certificates'
  AND public.is_email_verified(auth.uid())
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can delete own certificates" ON storage.objects;
CREATE POLICY "Users can delete own certificates"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'certificates'
  AND public.is_email_verified(auth.uid())
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Recruiters can view uploaded certificate files" ON storage.objects;
DROP POLICY IF EXISTS "Recruiters can view verified certificate files" ON storage.objects;
DROP POLICY IF EXISTS "Recruiters can view consented certificate files" ON storage.objects;
CREATE POLICY "Recruiters can view consented certificate files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'certificates'
  AND public.has_role(auth.uid(), 'recruiter'::public.app_role)
  AND public.is_email_verified(auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.certificates c
    JOIN public.candidate_consents cc ON cc.certificate_id = c.id
    WHERE c.certificate_url = name
      AND cc.revoked_at IS NULL
      AND cc.expires_at > now()
      AND (cc.recruiter_id = auth.uid() OR cc.scope = 'verified_recruiters')
  )
);

-- Allow institutions to view verification logs strictly for certificates they issued
DROP POLICY IF EXISTS "Institutions can view logs for own issued certificates" ON public.verification_logs;
CREATE POLICY "Institutions can view logs for own issued certificates"
ON public.verification_logs
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'institution'::public.app_role)
  AND public.is_email_verified(auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.issued_certificates ic
    WHERE ic.certificate_id = verification_logs.certificate_id
      AND ic.institution_id = auth.uid()
  )
);
