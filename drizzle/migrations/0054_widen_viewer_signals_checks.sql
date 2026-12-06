ALTER TABLE public.viewer_signals DROP CONSTRAINT IF EXISTS viewer_signals_kind_check;
ALTER TABLE public.viewer_signals ADD CONSTRAINT viewer_signals_kind_check CHECK (kind IN ('question','reaction','request','report'));
ALTER TABLE public.viewer_signals DROP CONSTRAINT IF EXISTS viewer_signals_status_check;
ALTER TABLE public.viewer_signals ADD CONSTRAINT viewer_signals_status_check CHECK (status IN ('open','answered','dismissed','closed'));