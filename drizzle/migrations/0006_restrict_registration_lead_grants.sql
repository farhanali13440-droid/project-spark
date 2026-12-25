REVOKE ALL ON public.registration_leads FROM anon, authenticated;
GRANT SELECT (id, full_name, whatsapp, email, city, learn_goal, created_at) ON public.registration_leads TO authenticated;