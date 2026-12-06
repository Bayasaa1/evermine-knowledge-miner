CREATE OR REPLACE FUNCTION public.is_room_member(_room uuid, _user uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT _user IS NOT NULL AND _user = auth.uid() AND EXISTS (SELECT 1 FROM public.chat_room_members WHERE room_id = _room AND user_id = _user)
$$;
CREATE OR REPLACE FUNCTION public.is_room_admin(_room uuid, _user uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT _user IS NOT NULL AND _user = auth.uid() AND EXISTS (SELECT 1 FROM public.chat_room_members WHERE room_id = _room AND user_id = _user AND role IN ('owner','admin'))
$$;