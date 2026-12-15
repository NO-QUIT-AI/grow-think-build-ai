CREATE TABLE public.external_mirror_control (id boolean PRIMARY KEY DEFAULT true CHECK (id), enabled boolean NOT NULL DEFAULT true);
GRANT ALL ON public.external_mirror_control TO service_role;
ALTER TABLE public.external_mirror_control ENABLE ROW LEVEL SECURITY;
INSERT INTO public.external_mirror_control (id, enabled) VALUES (true, true);
ALTER TABLE public.external_mirror_outbox ADD COLUMN event_sequence bigint GENERATED ALWAYS AS IDENTITY;
CREATE INDEX external_mirror_outbox_sequence_idx ON public.external_mirror_outbox(user_id, table_name, record_id, event_sequence DESC);
CREATE FUNCTION public.capture_external_mirror_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE r record;
BEGIN
  IF NOT COALESCE((SELECT enabled FROM public.external_mirror_control WHERE id=true),false) THEN RETURN NULL; END IF;
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  INSERT INTO public.external_mirror_outbox(user_id,table_name,record_id,operation)
    VALUES(r.user_id,TG_TABLE_NAME,r.id,CASE WHEN TG_OP='DELETE' THEN 'delete' ELSE 'upsert' END);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'External mirror event could not be captured (SQLSTATE %)', SQLSTATE;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.capture_external_mirror_event() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_conversation_mirror AFTER INSERT OR UPDATE OR DELETE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.capture_external_mirror_event();
CREATE TRIGGER capture_message_mirror AFTER INSERT OR UPDATE OR DELETE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.capture_external_mirror_event();
CREATE TRIGGER capture_memory_mirror AFTER INSERT OR UPDATE OR DELETE ON public.memories FOR EACH ROW EXECUTE FUNCTION public.capture_external_mirror_event();
COMMENT ON TABLE public.external_mirror_control IS 'Private instant-off switch for external Phase A writes; app reads always use Lovable Cloud.';