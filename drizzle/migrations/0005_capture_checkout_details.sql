CREATE TABLE public.registration_leads (
 id uuid PRIMARY KEY,
 full_name text NOT NULL,
 whatsapp text NOT NULL,
 email text NOT NULL,
 city text NOT NULL,
 learn_goal text,
 token_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT (id, full_name, whatsapp, email, city, learn_goal, created_at) ON public.registration_leads TO authenticated;
GRANT ALL ON public.registration_leads TO service_role;
ALTER TABLE public.registration_leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read registration leads" ON public.registration_leads FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX registration_leads_created_idx ON public.registration_leads (created_at DESC, id);
ALTER TABLE public.payments ADD COLUMN registration_lead_id uuid REFERENCES public.registration_leads(id);
CREATE UNIQUE INDEX payments_registration_lead_idx ON public.payments(registration_lead_id);
