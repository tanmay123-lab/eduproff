-- Public signup metadata is user-controlled; new accounts always start as candidates.
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'candidate'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  INSERT INTO public.profiles (user_id, full_name)
  VALUES (NEW.id, left(NEW.raw_user_meta_data ->> 'full_name', 200))
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Existing privileged assignments may have originated from the same public metadata.
INSERT INTO public.user_roles (user_id, role)
SELECT DISTINCT user_id, 'candidate'::public.app_role
FROM public.user_roles
WHERE role IN ('recruiter'::public.app_role, 'institution'::public.app_role)
ON CONFLICT (user_id, role) DO NOTHING;

DELETE FROM public.user_roles
WHERE role IN ('recruiter'::public.app_role, 'institution'::public.app_role);
