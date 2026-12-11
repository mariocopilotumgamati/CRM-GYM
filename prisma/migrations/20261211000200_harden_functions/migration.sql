-- Endurecimiento para PostgreSQL gestionado. Sin cambio de comportamiento para la aplicación.
-- Las funciones de protección del historial solo lanzan una excepción: se fija su search_path.
ALTER FUNCTION public.reject_compensation_mutation() SET search_path = pg_catalog;
ALTER FUNCTION public.reject_closing_correction_mutation() SET search_path = pg_catalog;

-- Supabase crea public.rls_auto_enable() (disparador de eventos) y la deja ejecutable por la API
-- pública. El disparador de eventos no necesita EXECUTE; solo existe en Supabase.
DO $$
BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM authenticated;
    END IF;
  END IF;
END $$;
