-- 10,000 made-up learners for tests/tools/load.mjs (NFR-009). ONLY for a copy of the database, never the one you use:
--
--   docker exec qademy-postgres-1 psql -U qademy -d postgres -c 'create database qademy_load'
--   docker exec qademy-postgres-1 sh -c 'pg_dump -U qademy qademy | psql -q -U qademy -d qademy_load'
--   docker exec -i qademy-postgres-1 psql -q -U qademy -d qademy_load < tests/tools/load-data.sql
--   docker exec -i qademy-postgres-1 psql -tA -U qademy -d qademy_load < tests/tools/load-pages.sql > pages.json
--
-- Start the API on it with its own DATABASE_URL, REDIS_URL (another number, such as redis://localhost:6379/6), MEILI_INDEX and
-- API_PORT. Afterwards: drop database qademy_load, delete that search index and empty that Redis number.

-- Stop at the first error, or psql would go on past the check below; and all or nothing.
\set ON_ERROR_STOP on
begin;
do $$ begin if current_database() !~ '_load$' then raise exception 'Only for a copy whose name ends in _load, not %', current_database(); end if; end $$;

insert into "User"(id, email, name, "updatedAt", "emailVerifiedAt", "createdAt")
  select 'load'||n, 'load'||n||'@load.test', 'Load Learner '||n, now(), now(), now() - interval '60 days' from generate_series(1, 10000) n;
insert into "Session"(id, "userId", "refreshTokenHash", "expiresAt")
  select 'ls'||n, 'load'||n, encode(sha256(('load-token-'||n)::bytea), 'hex'), now() + interval '10 days' from generate_series(1, 10000) n;
-- Two courses each, half done, with two weeks of learning days and two tries at ten quizzes.
create temp table c as select id, row_number() over (order by slug) - 1 as k from "Course" where status = 'PUBLISHED' and "contentPath" is not null;
insert into "Enrollment"(id, "userId", "courseId", "progressPct")
  select 'le'||n||'-'||j, 'load'||n, c.id, 50 from generate_series(1, 10000) n, generate_series(0, 1) j, c where c.k = (n + j * 7) % (select count(*) from c);
create temp table lp as
  select l.id, s."courseId", row_number() over (partition by s."courseId" order by s.position, l.position) r, count(*) over (partition by s."courseId") t
  from "Lecture" l join "Section" s on s.id = l."sectionId";
insert into "LectureProgress"(id, "userId", "lectureId", "completedAt", "updatedAt")
  select e.id||'-'||lp.r, e."userId", lp.id, now() - interval '3 days', now() - interval '3 days'
  from "Enrollment" e join lp on lp."courseId" = e."courseId" and lp.r <= lp.t / 2 where e.id like 'le%-%' and e."userId" like 'load%';
insert into "LearnerActivity"("userId", "courseId", day)
  select e."userId", e."courseId", current_date - d from "Enrollment" e, generate_series(1, 14) d where e."userId" like 'load%';
insert into "QuizAttempt"(id, "quizId", "userId", "scorePct", answers, "createdAt")
  select 'qa'||row_number() over (), q.id, e."userId", 60 + (row_number() over ()) % 41,
    '{"source":"server","given":[[1],[2],[0],[3],[1]],"right":[true,true,true,false,true],"correct":4,"total":5,"late":false}'::jsonb, now() - interval '4 days'
  from "Enrollment" e,
    lateral (select z.id from "Quiz" z join "Lecture" l on l.id = z."lectureId" join "Section" s on s.id = l."sectionId" where s."courseId" = e."courseId" limit 10) q,
    generate_series(1, 2) k
  where e."userId" like 'load%';
update "Course" c set "enrollmentCount" = (select count(*) from "Enrollment" e where e."courseId" = c.id);
commit;
analyze;
