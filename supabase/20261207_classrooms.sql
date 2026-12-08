-- Apply after schema.sql. New tables deny direct writes; RPCs enforce identity.
begin;
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('learner','teacher','admin'));

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id),
  name text not null check (length(name) between 1 and 120),
  invite_code uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create index on public.classes(teacher_id);
create table public.class_members (
  class_id uuid not null references public.classes(id) on delete cascade,
  learner_id uuid not null references public.profiles(id),
  display_name text not null,
  joined_at timestamptz not null default now(),
  primary key(class_id,learner_id)
);
create index on public.class_members(learner_id);
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  module_id uuid not null references public.modules(id),
  title text not null check(length(title) between 1 and 120),
  attempt_limit integer not null check(attempt_limit between 1 and 10),
  feedback_policy text not null check(feedback_policy in ('immediate','teacher_release')),
  released_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.assignments(class_id);
create table public.quiz_sessions (
  id uuid primary key,
  learner_id uuid not null references public.profiles(id),
  module_id uuid not null references public.modules(id),
  assignment_id uuid references public.assignments(id),
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  status text not null default 'in_progress' check(status in ('in_progress','interrupted','abandoned','completed')),
  attempt_id uuid references public.attempts(id),
  bank_hash text not null
);
create index on public.quiz_sessions(learner_id);
alter table public.attempts add column assignment_id uuid references public.assignments(id);
alter table public.attempts add column session_id uuid unique references public.quiz_sessions(id);
alter table public.attempts add column scoring_version text;
alter table public.attempts add column feedback_policy text;
alter table public.attempts add column score_email_claimed_at timestamptz;
create index on public.attempts(assignment_id,learner_id);
-- Legacy times are retained but must not be used as measured quiz durations.
create table public.attempt_reviews (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  content jsonb not null
);
create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id),
  question_id uuid references public.questions(id) on delete set null,
  details text not null check(length(details) between 10 and 2000),
  created_at timestamptz not null default now()
);

create function public.owns_class(p_class uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from classes c join profiles p on p.id=c.teacher_id
    where c.id=p_class and c.teacher_id=auth.uid() and p.role='teacher');
$$;
create function public.in_class(p_class uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from class_members where class_id=p_class and learner_id=auth.uid());
$$;
create function public.can_review(p_attempt uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from attempts a left join assignments t on t.id=a.assignment_id
    where a.id=p_attempt and (public.is_admin(auth.uid()) or public.owns_class(t.class_id)
      or (a.learner_id=auth.uid() and (a.assignment_id is null or a.feedback_policy='immediate' or t.released_at is not null))));
$$;

alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.assignments enable row level security;
alter table public.quiz_sessions enable row level security;
alter table public.attempt_reviews enable row level security;
alter table public.question_reports enable row level security;
revoke all on public.classes,public.class_members,public.assignments,public.quiz_sessions,public.attempt_reviews,public.question_reports from anon,authenticated;
grant select on public.classes,public.class_members,public.assignments,public.quiz_sessions,public.attempt_reviews,public.question_reports to authenticated;
grant all on public.classes,public.class_members,public.assignments,public.quiz_sessions,public.attempt_reviews,public.question_reports to service_role;
create policy class_read on classes for select to authenticated using(public.owns_class(id) or public.in_class(id));
-- Invite codes are accessible to members; teachers can rotate them at any time.
create policy member_read on class_members for select to authenticated using(public.owns_class(class_id) or learner_id=auth.uid());
create policy assignment_read on assignments for select to authenticated using(public.owns_class(class_id) or public.in_class(class_id));
create policy session_read on quiz_sessions for select to authenticated using(learner_id=auth.uid());
create policy review_read on attempt_reviews for select to authenticated using(public.can_review(attempt_id));
create policy report_read on question_reports for select to authenticated using(reporter_id=auth.uid() or public.is_admin(auth.uid()));
create policy teacher_attempt_read on attempts for select to authenticated using(exists(select 1 from assignments where assignments.id=attempts.assignment_id and public.owns_class(class_id)));
drop policy if exists "Attempt answers are readable by owner or admin" on attempt_answers;
create policy "Attempt answers are readable by owner or admin" on attempt_answers for select to authenticated using(public.can_review(attempt_id));

create function public.classroom_action(p_action text,p_values jsonb) returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); r text; c uuid; result uuid;
begin
  select role into r from profiles where id=u;
  if u is null then raise exception 'Sign in first'; end if;
  if p_action='join' then
    if r<>'learner' then raise exception 'Only learner accounts can join'; end if;
    select id into c from classes where invite_code=(p_values->>'code')::uuid;
    if c is null then raise exception 'Invitation not found'; end if;
    insert into class_members(class_id,learner_id,display_name)
      select c,u,coalesce(nullif(full_name,''),'Learner') from profiles where id=u on conflict do nothing;
    return c;
  end if;
  if r<>'teacher' then raise exception 'Teacher access required'; end if;
  if p_action='create' then
    insert into classes(teacher_id,name) values(u,btrim(p_values->>'name')) returning id into result;
    return result;
  end if;
  c:=(p_values->>'classId')::uuid;
  if not public.owns_class(c) then raise exception 'Class access denied'; end if;
  if p_action='rotate' then
    update classes set invite_code=gen_random_uuid() where id=c; return c;
  elsif p_action='assign' then
    if not exists(select 1 from modules where id=(p_values->>'moduleId')::uuid and is_published and question_count>0) then raise exception 'Module unavailable'; end if;
    insert into assignments(class_id,module_id,title,attempt_limit,feedback_policy)
      values(c,(p_values->>'moduleId')::uuid,btrim(p_values->>'title'),(p_values->>'limit')::integer,p_values->>'feedback') returning id into result;
    return result;
  elsif p_action='release' then
    update assignments set released_at=coalesce(released_at,now()) where id=(p_values->>'assignmentId')::uuid and class_id=c returning id into result;
    if result is null then raise exception 'Assignment not found'; end if;
    return result;
  end if;
  raise exception 'Unknown classroom action';
end $$;

-- A content fingerprint detects changes made while a learner has a draft open.
create function public.quiz_bank_hash(p_module uuid) returns text language sql stable security definer set search_path=public as $$
  select md5(coalesce(jsonb_agg(jsonb_build_object('q',q,'options',(select jsonb_agg(o order by o.order_index) from question_options o where o.question_id=q.id),'key',(select to_jsonb(k) from question_answer_keys k where k.question_id=q.id),'explanation',(select e.content from question_explanations e where e.question_id=q.id),'stimulus',(select s.content from question_stimuli s where s.id=q.stimulus_id)) order by q.order_index)::text,'')) from questions q where q.module_id=p_module;
$$;
create function public.quiz_session_action(p_id uuid,p_slug text,p_assignment uuid,p_action text) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); m uuid; s quiz_sessions%rowtype; t assignments%rowtype;
begin
  if u is null then raise exception 'Sign in first'; end if;
  select id into m from modules where slug=p_slug and is_published;
  if m is null then raise exception 'Module unavailable'; end if;
  if p_action='start' then
    if p_assignment is not null then
      select * into t from assignments where id=p_assignment and module_id=m;
      if t.id is null or not public.in_class(t.class_id) then raise exception 'Assignment access denied'; end if;
    end if;
    insert into quiz_sessions(id,learner_id,module_id,assignment_id,bank_hash) values(p_id,u,m,p_assignment,public.quiz_bank_hash(m)) on conflict(id) do nothing;
  end if;
  select * into s from quiz_sessions where id=p_id and learner_id=u and module_id=m and assignment_id is not distinct from p_assignment for update;
  if s.id is null then raise exception 'Session not found'; end if;
  if p_action not in ('start','resume','interrupt','abandon') then raise exception 'Unknown session action'; end if;
  if s.status='abandoned' and p_action<>'abandon' then raise exception 'This session was discarded; start again'; end if;
  if s.status<>'completed' then
    update quiz_sessions set status=case p_action when 'interrupt' then 'interrupted' when 'abandon' then 'abandoned' else 'in_progress' end,last_seen_at=now() where id=p_id returning * into s;
  end if;
  return jsonb_build_object('id',s.id,'startedAt',s.started_at,'status',s.status,'attemptId',s.attempt_id);
end $$;

create function public.finish_quiz(p_id uuid,p_slug text,p_answers jsonb) returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); s quiz_sessions%rowtype; t assignments%rowtype; result uuid; review jsonb;
begin
  if u is null then raise exception 'Sign in first'; end if;
  -- Serialise submissions per learner, including different sessions for one assignment.
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  select * into s from quiz_sessions where id=p_id and learner_id=u for update;
  if s.id is null or not exists(select 1 from modules where id=s.module_id and slug=p_slug and is_published) then raise exception 'Session unavailable'; end if;
  if s.attempt_id is not null then return s.attempt_id; end if;
  if s.status='abandoned' then raise exception 'This session was discarded'; end if;
  -- Keep the bank stable between fingerprint validation, scoring and snapshotting.
  -- The parent locks also block new FK children while this submission commits.
  perform 1 from modules where id=s.module_id for update;
  perform 1 from questions where module_id=s.module_id order by id for update;
  perform 1 from question_options o join questions q on q.id=o.question_id where q.module_id=s.module_id order by o.id for update of o;
  perform 1 from question_answer_keys k join questions q on q.id=k.question_id where q.module_id=s.module_id order by k.question_id for update of k;
  perform 1 from question_explanations e join questions q on q.id=e.question_id where q.module_id=s.module_id order by e.question_id for update of e;
  perform 1 from question_stimuli where module_id=s.module_id order by id for update;
  if s.bank_hash<>public.quiz_bank_hash(s.module_id) then raise exception 'Questions changed; discard the draft and start again'; end if;
  if s.assignment_id is not null then
    select * into t from assignments where id=s.assignment_id;
    if not public.in_class(t.class_id) then raise exception 'Assignment access denied'; end if;
    if (select count(*) from attempts where assignment_id=t.id and learner_id=u)>=t.attempt_limit then raise exception 'Assignment attempt limit reached'; end if;
  end if;
  if p_answers is null or jsonb_typeof(p_answers)<>'array' then raise exception 'Invalid answers'; end if;
  if jsonb_array_length(p_answers) not between 1 and 250 then raise exception 'Invalid answers'; end if;
  if (select count(*) from jsonb_array_elements(p_answers))<>(select count(distinct a->>'questionId') from jsonb_array_elements(p_answers) a) then raise exception 'Invalid answers'; end if;
  if exists(select 1 from jsonb_array_elements(p_answers) a where not exists(select 1 from questions q where q.id::text=a->>'questionId' and q.module_id=s.module_id)
    or (a->>'selectedOptionId' is not null and not exists(select 1 from question_options o where o.id::text=a->>'selectedOptionId' and o.question_id::text=a->>'questionId'))) then raise exception 'Invalid question or option'; end if;
  if exists(select 1 from questions q left join question_answer_keys k on k.question_id=q.id where q.module_id=s.module_id and k.question_id is null) then raise exception 'Question bank requires review'; end if;
  select attempt_id into result from public.submit_quiz_attempt(u,p_slug,p_answers);
  update attempts set started_at=s.started_at,session_id=s.id,assignment_id=s.assignment_id,scoring_version='count-correct-v1',feedback_policy=coalesce(t.feedback_policy,'immediate') where id=result;
  select jsonb_agg(jsonb_build_object(
    'questionId',q.id,'prompt',q.prompt,'skill',coalesce(q.metadata->>'skill','Unclassified'),
    'objective',q.metadata->>'objective','version',md5(public.quiz_bank_hash(s.module_id)||q.id::text),
    'stimulus',(select content from question_stimuli where id=q.stimulus_id),
    'options',(select jsonb_agg(jsonb_build_object('id',o.id,'text',o.option_text) order by o.order_index) from question_options o where o.question_id=q.id),
    'selectedOptionId',a.selected_option_id,'selectedOptionText',selected.option_text,
    'correctOptionId',k.correct_option_id,'correctOptionText',correct.option_text,
    'isCorrect',a.is_correct,'explanation',e.content
  ) order by q.order_index) into review from questions q
  join attempt_answers a on a.question_id=q.id and a.attempt_id=result
  join question_answer_keys k on k.question_id=q.id
  join question_options correct on correct.id=k.correct_option_id
  left join question_options selected on selected.id=a.selected_option_id
  left join question_explanations e on e.question_id=q.id where q.module_id=s.module_id;
  insert into attempt_reviews(attempt_id,content) values(result,review);
  -- Message and score commit together, so a retry never sends a second notice.
  with notice as (
    insert into messages(sender_id,subject,body,message_type)
    values(null,'Quiz score saved','Your quiz score was saved. Open the attempt from your class or progress history to review the available feedback.','score') returning id
  ) insert into message_recipients(message_id,recipient_id) select id,u from notice;
  update quiz_sessions set attempt_id=result,status='completed',last_seen_at=now() where id=s.id;
  return result;
end $$;

-- Do not allow destructive bank replacement to cascade away historical answers.
create function public.protect_recorded_question() returns trigger language plpgsql set search_path=public as $$
begin
  if exists(select 1 from attempt_answers where question_id=old.id) then
    raise exception 'This question has recorded attempts; preserve its identity and history';
  end if;
  return old;
end $$;
create trigger protect_recorded_question before delete on questions for each row execute function public.protect_recorded_question();

-- Preserve optional score emails without sending another one for a retried POST.
-- A claim is at-most-once; delivery remains best effort, not a durable mail queue.
create function public.claim_score_email(p_attempt uuid) returns boolean language plpgsql security definer set search_path=public as $$
begin
  update attempts set score_email_claimed_at=now()
    where id=p_attempt and learner_id=auth.uid() and score_email_claimed_at is null;
  return found;
end $$;
revoke all on function public.claim_score_email(uuid) from public,anon;
grant execute on function public.claim_score_email(uuid) to authenticated;

create function public.report_question(p_question uuid,p_details text) returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists(select 1 from questions q join modules m on m.id=q.module_id where q.id=p_question and m.is_published) then raise exception 'Question unavailable'; end if;
  if (select count(*) from question_reports where reporter_id=auth.uid() and created_at>now()-interval '1 hour')>=20 then raise exception 'Please wait before sending more reports'; end if;
  insert into question_reports(reporter_id,question_id,details) values(auth.uid(),p_question,btrim(p_details));
end $$;

revoke all on function public.owns_class(uuid),public.in_class(uuid),public.can_review(uuid),public.classroom_action(text,jsonb),public.quiz_bank_hash(uuid),public.quiz_session_action(uuid,text,uuid,text),public.finish_quiz(uuid,text,jsonb),public.report_question(uuid,text) from public,anon;
grant execute on function public.owns_class(uuid),public.in_class(uuid),public.can_review(uuid),public.classroom_action(text,jsonb),public.quiz_session_action(uuid,text,uuid,text),public.finish_quiz(uuid,text,jsonb),public.report_question(uuid,text) to authenticated;
-- Fingerprints must not be used to expose answer keys through a public RPC.
revoke all on function public.quiz_bank_hash(uuid) from authenticated;
commit;
