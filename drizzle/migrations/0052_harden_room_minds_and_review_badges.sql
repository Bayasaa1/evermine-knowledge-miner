CREATE OR REPLACE FUNCTION public.validate_room_message()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE r public.chat_rooms; p text; n text;
BEGIN
 SELECT * INTO r FROM public.chat_rooms WHERE id=NEW.room_id;
 IF TG_OP='INSERT' THEN
  NEW.moderator_pending := NEW.sender_kind='user' AND r.moderator_mode;
  IF NEW.sender_kind NOT IN ('user','mind') THEN RAISE EXCEPTION 'Invalid sender'; END IF;
  IF r.moderator_mode AND NEW.sender_kind='mind' AND (auth.uid() IS DISTINCT FROM r.owner_id OR r.turn_token IS NULL OR NEW.mind_id IS DISTINCT FROM r.active_mind_id) THEN RAISE EXCEPTION 'The owner must select a Mind turn'; END IF;
  IF NEW.sender_kind='mind' THEN
   SELECT mind_name INTO n FROM public.chat_room_minds WHERE room_id=NEW.room_id AND mind_id=NEW.mind_id LIMIT 1;
   IF n IS NULL THEN RAISE EXCEPTION 'This Mind is not in the room'; END IF;
   NEW.author_name := n;
   IF NOT r.moderator_mode AND auth.uid() IS NOT NULL
      AND NOT public.is_room_admin(NEW.room_id, auth.uid())
      AND NOT EXISTS (SELECT 1 FROM public.chat_room_messages m WHERE m.room_id=NEW.room_id AND m.sender_user_id=auth.uid() AND m.sender_kind='user' AND m.created_at > now()-interval '10 minutes')
   THEN RAISE EXCEPTION 'Mind replies follow a question you asked'; END IF;
  END IF;
 END IF;
 IF NEW.attachment IS NOT NULL THEN
  IF NEW.sender_kind <> 'user' OR NEW.attachment->>'kind' NOT IN ('image','video','mind') THEN RAISE EXCEPTION 'Invalid attachment'; END IF;
  IF NEW.attachment->>'kind' IN ('image','video') THEN
   p:=NEW.attachment->>'path';
   IF p IS NULL OR p NOT LIKE NEW.room_id::text || '/' || NEW.sender_user_id::text || '/%' THEN RAISE EXCEPTION 'Invalid media path'; END IF;
  ELSIF coalesce(NEW.attachment->>'mindId','')='' THEN RAISE EXCEPTION 'Missing Mind'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.validate_mind_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.rating < 1 OR NEW.rating > 5 THEN
    RAISE EXCEPTION 'rating must be between 1 and 5';
  END IF;
  IF NEW.video_proof_url IS NOT NULL THEN
    NEW.video_proof_url = btrim(NEW.video_proof_url);
    IF NEW.video_proof_url = '' THEN
      NEW.video_proof_url = NULL;
    ELSIF NEW.video_proof_url !~* '^https?://[^\s<>"''`]+$' THEN
      RAISE EXCEPTION 'proof link must be a valid http(s) URL';
    END IF;
  END IF;
  NEW.updated_at = now();
  NEW.paid_owner = EXISTS (
    SELECT 1 FROM public.mind_purchases mp WHERE mp.user_id = NEW.user_id AND mp.mind_id = NEW.mind_id
  );
  -- A self-created deployment record proves nothing, so the badge is never self-granted.
  NEW.verified_deployment = false;
  RETURN NEW;
END $$;

UPDATE public.mind_reviews SET verified_deployment = false WHERE verified_deployment = true;