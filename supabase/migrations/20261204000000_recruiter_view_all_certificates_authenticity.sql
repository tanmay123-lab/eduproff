-- Allow authenticated recruiters to view all student-uploaded certificates
-- (including verified/genuine, failed/invalid/not genuine, and pending)
-- so recruiters can inspect authenticity status and uploaded documents.

DROP POLICY IF EXISTS "Recruiters can view verified certificates" ON public.certificates;
DROP POLICY IF EXISTS "Recruiters can view all uploaded certificates" ON public.certificates;

CREATE POLICY "Recruiters can view all uploaded certificates"
ON public.certificates
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'recruiter'::public.app_role));

-- Allow authenticated recruiters to view uploaded certificate files in storage
-- regardless of verification status, matching either exact storage path or suffix.
DROP POLICY IF EXISTS "Recruiters can view verified certificate files" ON storage.objects;
DROP POLICY IF EXISTS "Recruiters can view uploaded certificate files" ON storage.objects;

CREATE POLICY "Recruiters can view uploaded certificate files"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'certificates'
  AND public.has_role(auth.uid(), 'recruiter'::public.app_role)
  AND EXISTS (
    SELECT 1
    FROM public.certificates c
    WHERE c.certificate_url = name
       OR c.certificate_url LIKE '%/' || name
  )
);
