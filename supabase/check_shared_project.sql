-- Read-only check for a Supabase project that Tower Empire shares with other apps.
-- It changes nothing. Run it in Supabase → SQL Editor BEFORE turning on anonymous sign-ins.
--
-- Why: every Tower Empire player (guest or email) becomes a signed-in user of the WHOLE project.
-- If one of your other apps has a rule like "any signed-in user may read this table",
-- strangers playing the game could read that table too.
--
-- Each row below is a rule in your other apps that signed-in users fall under.
-- Look at the "rule" column:
--   fine   → compares a column with auth.uid(), e.g.  (auth.uid() = user_id)
--   check  → true, auth.uid() IS NOT NULL, auth.role() = 'authenticated'
--            (these let in ANY signed-in user, including Tower Empire players)
-- Rows marked "no row-level security" are open to anyone who has the project key, signed in or not.

select "table", policy, action, applies_to, rule
from (
  select
    p.schemaname || '.' || p.tablename                       as "table",
    p.policyname::text                                       as policy,
    p.cmd::text                                              as action,
    array_to_string(p.roles, ', ')                           as applies_to,
    concat_ws('  |  write check: ', p.qual, p.with_check)    as rule
  from pg_policies p
  where p.tablename <> 'tower_saves'
    and p.permissive = 'PERMISSIVE'
    and p.roles && array['public', 'authenticated']::name[]
    and p.schemaname not in ('auth', 'realtime', 'supabase_functions', 'vault', 'extensions')

  union all

  select
    n.nspname || '.' || c.relname,
    '(no row-level security)',
    'ALL',
    'everyone',
    'RLS is switched off on this table'
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p')
    and not c.relrowsecurity
    and n.nspname = 'public'
) t
order by 1, 2;
