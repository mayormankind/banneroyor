-- 0013: read-only demo account, daily recall caps, safe search excerpts
--
-- Apply BEFORE creating/seeding the public demo account. Safe to apply
-- while no demo user exists: every guard keys off the caller's JWT
-- app_metadata role, which only the seeded demo user carries. The web
-- code also tolerates this migration not being applied yet (demo recall
-- fails closed, owner recall fails open, excerpts parse both formats).
--
-- Demo model: a normal auth user with app_metadata {"role": "demo"}.
-- app_metadata is admin-controlled, so the demo user cannot remove it.
-- Enforcement is layered:
--   1. restrictive RLS policies deny insert/update/delete for demo,
--   2. BEFORE triggers raise on any write attempt, which also covers
--      security-definer RPCs (finalize/delete/retry/begin/cancel/notify)
--      because they run with the caller's JWT,
--   3. enqueue_meeting_job refuses demo callers (it writes only to the
--      queue, so no table trigger would catch it),
--   4. storage policies deny demo writes to the recordings bucket.
-- Service-role paths (worker, seed scripts) are unaffected: their JWT
-- carries no demo role.

-- ---------------------------------------------------------------------------
-- Demo identity helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_demo_user()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'demo'
     and not public.is_service_role();
$$;

create or replace function public.assert_not_demo()
returns trigger
language plpgsql
as $$
begin
  if public.is_demo_user() then
    raise exception 'demo account is read-only'
      using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

-- ---------------------------------------------------------------------------
-- Restrictive RLS + write triggers on every user-owned table
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'meetings', 'participants', 'speaker_profiles',
    'transcript_segments', 'summaries', 'key_points', 'decisions',
    'action_items', 'questions', 'processing_jobs',
    'processing_job_events', 'capture_sessions', 'capture_parts',
    'live_transcript_segments', 'live_intelligence_items'
  ]
  loop
    execute format(
      'create policy %I on public.%I as restrictive for insert to authenticated '
      'with check (not public.is_demo_user())',
      t || '_demo_no_insert', t);
    execute format(
      'create policy %I on public.%I as restrictive for update to authenticated '
      'using (not public.is_demo_user()) '
      'with check (not public.is_demo_user())',
      t || '_demo_no_update', t);
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated '
      'using (not public.is_demo_user())',
      t || '_demo_no_delete', t);
    execute format(
      'create trigger %I before insert or update or delete on public.%I '
      'for each row execute function public.assert_not_demo()',
      t || '_demo_read_only', t);
  end loop;
end $$;

-- Storage: demo may read its seeded recordings (signed URLs) but never
-- write objects. Scoped to the recordings bucket.
create policy recordings_demo_no_insert on storage.objects
  as restrictive for insert to authenticated
  with check (
    bucket_id <> 'meeting-recordings' or not public.is_demo_user()
  );
create policy recordings_demo_no_update on storage.objects
  as restrictive for update to authenticated
  using (bucket_id <> 'meeting-recordings' or not public.is_demo_user())
  with check (bucket_id <> 'meeting-recordings' or not public.is_demo_user());
create policy recordings_demo_no_delete on storage.objects
  as restrictive for delete to authenticated
  using (bucket_id <> 'meeting-recordings' or not public.is_demo_user());

-- ---------------------------------------------------------------------------
-- enqueue_meeting_job: refuse demo callers (queue writes bypass table
-- triggers). Body unchanged from 0006 apart from the demo check.
-- ---------------------------------------------------------------------------

create or replace function public.enqueue_meeting_job(
  p_meeting_id uuid,
  p_job_id uuid,
  p_job_type text default 'process_meeting',
  p_delay_seconds integer default 0
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_msg_id bigint;
begin
  if public.is_demo_user() then
    raise exception 'demo account is read-only' using errcode = '42501';
  end if;
  select owner_id into v_owner from public.meetings where id = p_meeting_id;
  if v_owner is null then
    raise exception 'meeting not found';
  end if;
  if not public.is_service_role() and auth.uid() is distinct from v_owner then
    raise exception 'not authorized';
  end if;
  select pgmq.send(
    'meeting-processing',
    jsonb_build_object(
      'meeting_id', p_meeting_id,
      'job_id', p_job_id,
      'job_type', p_job_type
    ),
    greatest(p_delay_seconds, 0)
  ) into v_msg_id;
  return v_msg_id;
end;
$$;

grant execute on function public.enqueue_meeting_job(uuid, uuid, text, integer)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Daily recall caps
--
-- One counter row per scope per UTC day. No RLS policies: direct table
-- access is denied for anon/authenticated; the only path is the
-- claim_recall_usage RPC, which increments atomically under row locks.
-- Limits are passed by the web server from env vars. A user calling the
-- RPC directly with inflated limits can only consume quota faster, never
-- reset it, and the recall route always claims with server-side limits
-- before spending on OpenAI.
-- ---------------------------------------------------------------------------

create table public.recall_usage_daily (
  scope text not null check (scope in ('user', 'global')),
  scope_key text not null,
  usage_date date not null default current_date,
  question_count integer not null default 0 check (question_count >= 0),
  primary key (scope, scope_key, usage_date)
);

alter table public.recall_usage_daily enable row level security;
revoke all on public.recall_usage_daily from anon, authenticated;

create or replace function public.claim_recall_usage(
  p_user_limit integer,
  p_global_limit integer
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := current_date;
  v_global_count integer;
  v_user_count integer;
begin
  if v_uid is null then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_user_limit is null or p_global_limit is null
     or p_user_limit < 1 or p_global_limit < 1
     or p_user_limit > 100000 or p_global_limit > 100000 then
    raise exception 'invalid recall limits';
  end if;

  insert into public.recall_usage_daily (scope, scope_key, usage_date)
  values ('global', 'all', v_today), ('user', v_uid::text, v_today)
  on conflict do nothing;

  -- Lock in a consistent order (global, then user) to avoid deadlocks.
  select question_count into v_global_count
  from public.recall_usage_daily
  where scope = 'global' and scope_key = 'all' and usage_date = v_today
  for update;

  select question_count into v_user_count
  from public.recall_usage_daily
  where scope = 'user' and scope_key = v_uid::text and usage_date = v_today
  for update;

  if v_global_count >= p_global_limit then
    return 'global_limit';
  end if;
  if v_user_count >= p_user_limit then
    return 'user_limit';
  end if;

  update public.recall_usage_daily
  set question_count = question_count + 1
  where usage_date = v_today
    and ((scope = 'global' and scope_key = 'all')
      or (scope = 'user' and scope_key = v_uid::text));

  return 'ok';
end;
$$;

revoke execute on function public.claim_recall_usage(integer, integer)
  from public, anon;
grant execute on function public.claim_recall_usage(integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Safe search excerpts
-- ---------------------------------------------------------------------------

-- search_meetings, redefined from 0004 with sentinel highlight
-- delimiters (see v_headline_options). Runs as the caller so RLS
-- enforces ownership; results are grouped client-side by meeting.
create or replace function public.search_meetings(
  p_query text,
  p_types text[] default null,
  p_date_from timestamptz default null,
  p_date_to timestamptz default null,
  p_participant text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  meeting_id uuid,
  meeting_title text,
  meeting_date timestamptz,
  result_type text,
  result_id uuid,
  excerpt text,
  rank real,
  segment_start_ms bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_tsquery tsquery := websearch_to_tsquery('english', coalesce(p_query, ''));
  -- Highlight delimiters are control characters, not mark tags:
  -- ts_headline does not escape HTML in the source text, so emitting tags
  -- around user-controlled text invited stored XSS when the web app
  -- rendered excerpts. The web app parses these sentinels and renders
  -- text nodes only (apps/web/lib/search-excerpt.ts).
  v_headline_options text :=
    'StartSel=' || chr(1) || ', StopSel=' || chr(2) ||
    ', MaxFragments=2, MaxWords=30';
begin
  if p_query is null or btrim(p_query) = '' then
    return;
  end if;

  return query
  with owned_meetings as (
    select m.id, m.title, m.meeting_date
    from public.meetings m
    where m.owner_id = auth.uid()
      and (p_date_from is null or m.meeting_date >= p_date_from)
      and (p_date_to is null or m.meeting_date <= p_date_to)
      and (
        p_participant is null
        or exists (
          select 1 from public.participants p
          where p.meeting_id = m.id
            and p.display_name ilike '%' || p_participant || '%'
        )
      )
  ),
  hits as (
    select om.id as meeting_id, om.title, om.meeting_date,
           'meeting'::text as result_type, m.id as result_id,
           ts_headline('english', coalesce(m.title, '') || ' — ' || coalesce(m.description, ''),
                       v_tsquery, v_headline_options) as excerpt,
           ts_rank_cd(m.search_tsv, v_tsquery) as rank,
           null::bigint as segment_start_ms
    from owned_meetings om
    join public.meetings m on m.id = om.id
    where (p_types is null or 'meeting' = any (p_types))
      and m.search_tsv @@ v_tsquery

    union all
    select om.id, om.title, om.meeting_date, 'summary', s.id,
           ts_headline('english', s.summary, v_tsquery, v_headline_options),
           ts_rank_cd(s.search_tsv, v_tsquery), null
    from owned_meetings om
    join public.summaries s on s.meeting_id = om.id
    where (p_types is null or 'summary' = any (p_types))
      and s.search_tsv @@ v_tsquery

    union all
    select om.id, om.title, om.meeting_date, 'key_point', k.id,
           ts_headline('english', k.content, v_tsquery, v_headline_options),
           ts_rank_cd(k.search_tsv, v_tsquery), k.timestamp_ms
    from owned_meetings om
    join public.key_points k on k.meeting_id = om.id
    where (p_types is null or 'key_point' = any (p_types))
      and k.search_tsv @@ v_tsquery

    union all
    select om.id, om.title, om.meeting_date, 'decision', d.id,
           ts_headline('english', d.description, v_tsquery, v_headline_options),
           ts_rank_cd(d.search_tsv, v_tsquery), d.timestamp_ms
    from owned_meetings om
    join public.decisions d on d.meeting_id = om.id
    where (p_types is null or 'decision' = any (p_types))
      and d.search_tsv @@ v_tsquery

    union all
    select om.id, om.title, om.meeting_date, 'action_item', a.id,
           ts_headline('english', a.description, v_tsquery, v_headline_options),
           ts_rank_cd(a.search_tsv, v_tsquery), a.timestamp_ms
    from owned_meetings om
    join public.action_items a on a.meeting_id = om.id
    where (p_types is null or 'action_item' = any (p_types))
      and a.search_tsv @@ v_tsquery

    union all
    select om.id, om.title, om.meeting_date, 'question', q.id,
           ts_headline('english', q.question, v_tsquery, v_headline_options),
           ts_rank_cd(q.search_tsv, v_tsquery), q.timestamp_ms
    from owned_meetings om
    join public.questions q on q.meeting_id = om.id
    where (p_types is null or 'question' = any (p_types))
      and q.search_tsv @@ v_tsquery

    union all
    select om.id, om.title, om.meeting_date, 'transcript', t.id,
           ts_headline('english', coalesce(t.user_text, t.text), v_tsquery,
                       v_headline_options),
           ts_rank_cd(t.text_tsv, v_tsquery), t.start_ms::bigint
    from owned_meetings om
    join public.transcript_segments t on t.meeting_id = om.id
    where (p_types is null or 'transcript' = any (p_types))
      and t.text_tsv @@ v_tsquery
  )
  select h.meeting_id, h.title, h.meeting_date, h.result_type, h.result_id,
         h.excerpt, h.rank, h.segment_start_ms
  from hits h
  order by h.rank desc, h.meeting_date desc
  limit p_limit offset p_offset;
end;
$$;

grant execute on function public.search_meetings(text, text[], timestamptz, timestamptz, text, integer, integer)
  to authenticated;
