-- La función pertenece al event trigger interno; no es un endpoint para clientes.
revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
