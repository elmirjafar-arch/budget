-- Trigger functions are never called directly. (is_member / is_owner stay callable: the access rules use them,
-- and for someone signed out they simply answer "no", so signed-out requests see nothing rather than an error.)
revoke execute on function public.same_family() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
