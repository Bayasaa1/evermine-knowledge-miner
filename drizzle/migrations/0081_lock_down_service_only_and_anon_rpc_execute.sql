DO $$
BEGIN
  IF to_regprocedure('public.claim_mining_jobs_batch(integer, integer)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.claim_mining_jobs_batch(integer, integer) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.claim_mining_jobs_batch(integer, integer) TO service_role;
  END IF;
  IF to_regprocedure('public.claim_mining_worker(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.claim_mining_worker(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.claim_mining_worker(uuid) TO service_role;
  END IF;
  IF to_regprocedure('public.get_published_mind_package(text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.get_published_mind_package(text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.get_published_mind_package(text) TO service_role;
  END IF;
  IF to_regprocedure('public.allocate_crypto_intent(uuid, uuid, text, uuid, text, text, numeric, numeric)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.allocate_crypto_intent(uuid, uuid, text, uuid, text, text, numeric, numeric) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.allocate_crypto_intent(uuid, uuid, text, uuid, text, text, numeric, numeric) TO service_role;
  END IF;
  IF to_regprocedure('public.confirm_crypto_intent(uuid, text, timestamptz)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.confirm_crypto_intent(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.confirm_crypto_intent(uuid, text, timestamptz) TO service_role;
  END IF;
  IF to_regprocedure('public.guard_crypto_paid_price()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.guard_crypto_paid_price() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.guard_crypto_paid_price() TO service_role;
  END IF;
  IF to_regprocedure('public.guard_mining_references()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.guard_mining_references() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.guard_mining_references() TO service_role;
  END IF;
  IF to_regprocedure('public.guard_persona_handle()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.guard_persona_handle() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.guard_persona_handle() TO service_role;
  END IF;
  IF to_regprocedure('public.handle_new_user()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
  END IF;
  IF to_regprocedure('public.sync_crypto_subscription_cancel()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.sync_crypto_subscription_cancel() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.sync_crypto_subscription_cancel() TO service_role;
  END IF;
  IF to_regprocedure('public.sync_persona_name_to_projects()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.sync_persona_name_to_projects() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.sync_persona_name_to_projects() TO service_role;
  END IF;
  IF to_regprocedure('public.validate_mind_review()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.validate_mind_review() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.validate_mind_review() TO service_role;
  END IF;
  IF to_regprocedure('public.validate_mind_spec_owner()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.validate_mind_spec_owner() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.validate_mind_spec_owner() TO service_role;
  END IF;
  IF to_regprocedure('public.get_mining_status()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.get_mining_status() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_mining_status() TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.set_mining_paused(boolean)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.set_mining_paused(boolean) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.set_mining_paused(boolean) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.add_room_friend(uuid, uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.add_room_friend(uuid, uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.add_room_friend(uuid, uuid) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.block_user(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.block_user(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.block_user(uuid) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.claim_room_turn(uuid, uuid, text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.claim_room_turn(uuid, uuid, text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.claim_room_turn(uuid, uuid, text) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.complete_room_question(uuid, uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.complete_room_question(uuid, uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.complete_room_question(uuid, uuid) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.finish_room_turn(uuid, uuid, uuid, text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.finish_room_turn(uuid, uuid, uuid, text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.finish_room_turn(uuid, uuid, uuid, text) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.join_room_by_code(text, text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.join_room_by_code(text, text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.join_room_by_code(text, text) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.open_dm(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.open_dm(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.open_dm(uuid) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.set_room_member_role(uuid, text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.set_room_member_role(uuid, text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.set_room_member_role(uuid, text) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.my_duplicate_persona_ids()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.my_duplicate_persona_ids() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.my_duplicate_persona_ids() TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.persona_handle_taken(text, uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.persona_handle_taken(text, uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.persona_handle_taken(text, uuid) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.get_valid_room_mind_ids(uuid[])') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.get_valid_room_mind_ids(uuid[]) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_valid_room_mind_ids(uuid[]) TO authenticated, service_role;
  END IF;
END $$;
