ALTER TABLE public.staff_profiles
  ADD COLUMN IF NOT EXISTS job_title text;

CREATE TABLE public.employee_access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (char_length(btrim(email)) BETWEEN 3 AND 254),
  job_title text NOT NULL CHECK (char_length(btrim(job_title)) BETWEEN 2 AND 120),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid
);

GRANT INSERT ON public.employee_access_requests TO anon, authenticated;
GRANT SELECT ON public.employee_access_requests TO authenticated;
GRANT ALL ON public.employee_access_requests TO service_role;
ALTER TABLE public.employee_access_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can submit a pending employee request"
  ON public.employee_access_requests FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'pending' AND decided_at IS NULL AND decided_by IS NULL);
CREATE POLICY "Only administrators can view employee requests"
  ON public.employee_access_requests FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));

CREATE UNIQUE INDEX employee_access_requests_active_email_key
  ON public.employee_access_requests (lower(email))
  WHERE status IN ('pending', 'approved');