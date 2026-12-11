CREATE OR REPLACE FUNCTION public.guard_memory_subdomain()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF current_user NOT IN ('authenticated','anon') OR coalesce(current_setting('app.subdomain_rpc', true),'') = 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.subdomain IS NOT NULL OR NEW.custom_domain IS NOT NULL OR coalesce(NEW.subdomain_edits,0) <> 0 THEN
      RAISE EXCEPTION 'website names can only be set by publishing';
    END IF;
  ELSIF NEW.subdomain IS DISTINCT FROM OLD.subdomain
     OR NEW.custom_domain IS DISTINCT FROM OLD.custom_domain
     OR NEW.domain_status IS DISTINCT FROM OLD.domain_status
     OR NEW.subdomain_edits IS DISTINCT FROM OLD.subdomain_edits THEN
    RAISE EXCEPTION 'website names can only be changed by publishing or renaming';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_memory_subdomain ON public.memories;
CREATE TRIGGER guard_memory_subdomain BEFORE INSERT OR UPDATE ON public.memories
FOR EACH ROW EXECUTE FUNCTION public.guard_memory_subdomain();

CREATE OR REPLACE FUNCTION public.publish_build(_build_id uuid)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE m public.memories; base text; uname text; cand text; n int := 1;
BEGIN
  SELECT * INTO m FROM public.memories WHERE id = _build_id AND user_id = auth.uid();
  IF m.id IS NULL THEN RAISE EXCEPTION 'not found'; END IF;
  IF m.subdomain IS NOT NULL AND public.subdomain_valid(m.subdomain) THEN RETURN m.subdomain; END IF;
  SELECT public.slugify(coalesce(username, display_name, 'user')) INTO uname FROM public.profiles WHERE id = auth.uid();
  base := left(public.slugify(array_to_string((regexp_split_to_array(trim(coalesce(nullif(m.summary,''), m.prompt)), '\s+'))[1:2], ' ')), 18);
  IF base = '' THEN base := 'app'; END IF;
  base := left(base || '-' || coalesce(nullif(uname,''), 'user'), 36);
  base := trim(both '-' from base);
  IF length(base) < 3 THEN base := base || '-app'; END IF;
  cand := base;
  WHILE NOT public.check_subdomain_availability(cand) LOOP
    n := n + 1; cand := base || n;
  END LOOP;
  PERFORM set_config('app.subdomain_rpc','on',true);
  UPDATE public.memories SET subdomain = cand, domain_status = 'active' WHERE id = m.id;
  PERFORM set_config('app.subdomain_rpc','',true);
  RETURN cand;
END $function$;

CREATE OR REPLACE FUNCTION public.rename_build_subdomain(_build_id uuid, _subdomain text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE m public.memories; s text := lower(trim(_subdomain));
BEGIN
  SELECT * INTO m FROM public.memories WHERE id = _build_id AND user_id = auth.uid();
  IF m.id IS NULL THEN RAISE EXCEPTION 'not found'; END IF;
  IF m.subdomain_edits >= 1 THEN RAISE EXCEPTION 'already edited once'; END IF;
  IF NOT public.check_subdomain_availability(s) THEN RAISE EXCEPTION 'not available'; END IF;
  PERFORM set_config('app.subdomain_rpc','on',true);
  UPDATE public.memories SET subdomain = s, subdomain_edits = subdomain_edits + 1, domain_status = 'active' WHERE id = m.id;
  PERFORM set_config('app.subdomain_rpc','',true);
  RETURN s;
END $function$;