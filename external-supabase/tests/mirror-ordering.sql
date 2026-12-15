-- Run against the external database with ON_ERROR_STOP. All test changes roll back.
BEGIN;
DO $$
DECLARE
  record_id uuid := gen_random_uuid();
  owner_id uuid := gen_random_uuid();
  row_data jsonb;
BEGIN
  row_data := jsonb_build_object('id',record_id,'user_id',owner_id,'title','new edit',
    'created_at',now(),'updated_at',now());
  PERFORM public.noquitai_mirror_upsert('conversations',row_data,200);
  PERFORM public.noquitai_mirror_upsert('conversations',row_data || '{"title":"stale edit"}'::jsonb,100);
  IF (SELECT title FROM noquitai.conversations WHERE id=record_id) <> 'new edit' THEN
    RAISE EXCEPTION 'Late update overwrote the current mirror';
  END IF;
  PERFORM public.noquitai_mirror_delete('conversations',record_id,owner_id,300);
  PERFORM public.noquitai_mirror_upsert('conversations',row_data,200);
  IF EXISTS (SELECT 1 FROM noquitai.conversations WHERE id=record_id) THEN
    RAISE EXCEPTION 'Late retry resurrected a deleted record';
  END IF;
  IF has_function_privilege('anon','public.noquitai_mirror_upsert(text,jsonb,bigint)','EXECUTE')
    OR has_function_privilege('authenticated','public.noquitai_mirror_upsert(text,jsonb,bigint)','EXECUTE') THEN
    RAISE EXCEPTION 'Mirror RPC is exposed to app clients';
  END IF;
END $$;
ROLLBACK;