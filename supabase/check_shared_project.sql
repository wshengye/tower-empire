-- Read-only check for a Supabase project that Tower Empire shares with other apps.
-- It changes nothing. Run it in Supabase → SQL Editor BEFORE turning on anonymous sign-ins.
--
-- Why: every Tower Empire player (guest or email) becomes a signed-in user of the WHOLE project.
-- If one of your other apps trusts "any signed-in user", strangers playing the game get that trust too.
--
-- What each kind of row means:
--   rule            A row-level security rule that signed-in users fall under. Look at "detail":
--                     fine  → compares a column with auth.uid(), e.g. (auth.uid() = user_id)
--                     check → true, auth.uid() IS NOT NULL, auth.role() = 'authenticated'
--                   If "applies_to" includes public or anon, people who aren't signed in already have it.
--   no RLS          A table with row-level security off: open to anyone with the project key.
--   function        A function your apps defined. "runs as owner" ones skip row-level security,
--                   so check what they let a signed-in caller do.
--   sign-up trigger Runs for every new user, so every Tower Empire guest would set it off.

select kind, name, action, applies_to, detail
from (
  select
    'rule'                                                   as kind,
    p.schemaname || '.' || p.tablename                       as name,
    p.cmd::text                                              as action,
    array_to_string(p.roles, ', ')                           as applies_to,
    p.policyname || ':  ' || concat_ws('  |  write check: ', p.qual, p.with_check) as detail
  from pg_policies p
  where p.tablename <> 'tower_saves'
    and p.permissive = 'PERMISSIVE'
    and p.roles && array['public', 'authenticated']::name[]
    and p.schemaname not in ('auth', 'realtime', 'supabase_functions', 'vault', 'extensions')

  union all

  select 'no RLS', n.nspname || '.' || c.relname, 'ALL', 'everyone', 'Row-level security is switched off'
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p')
    and not c.relrowsecurity
    and n.nspname = 'public'

  union all

  select
    'function',
    n.nspname || '.' || p.proname,
    case when p.prosecdef then 'runs as owner (skips RLS)' else 'runs as caller' end,
    concat_ws(', ',
      case when has_function_privilege('anon', p.oid, 'EXECUTE') then 'anon' end,
      case when has_function_privilege('authenticated', p.oid, 'EXECUTE') then 'authenticated' end),
    pg_get_functiondef(p.oid)
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prokind = 'f'
    and p.proname <> 'touch_tower_saves'
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') -- skip extensions

  union all

  select 'sign-up trigger', t.tgname::text, 'INSERT on auth.users', 'every new user', pg_get_triggerdef(t.oid)
  from pg_trigger t
  where t.tgrelid = 'auth.users'::regclass
    and not t.tgisinternal
) t
order by 1, 2;
