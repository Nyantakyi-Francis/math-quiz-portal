import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const teacher = "10000000-0000-4000-8000-000000000001",
  other = "10000000-0000-4000-8000-000000000002";
const learner = "10000000-0000-4000-8000-000000000003",
  stranger = "10000000-0000-4000-8000-000000000004";
let db: PGlite,
  classId: string,
  assignmentId: string,
  question: string,
  correct: string,
  sessionId: string,
  attemptId: string;
async function identity(id: string) {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub','${id}',false); set role authenticated;`
  );
}
async function scalar(sql: string, params: unknown[] = []): Promise<string> {
  const result = await db.query<Record<string, string>>(sql, params);
  return Object.values(result.rows[0])[0];
}
describe("classrooms and submissions in PostgreSQL", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
    await db.exec(
      readFileSync("supabase/schema.sql", "utf8").replace(
        "create extension if not exists pgcrypto;",
        ""
      )
    );
    await db.exec(readFileSync("supabase/20261207_classrooms.sql", "utf8"));
    await db.exec(`grant usage on schema public to authenticated; grant select on public.profiles,public.modules,public.questions,public.question_options,public.attempts,public.attempt_answers to authenticated;
      insert into auth.users(id,email) values('${teacher}','teacher@test.invalid'),('${other}','other@test.invalid'),('${learner}','learner@test.invalid'),('${stranger}','stranger@test.invalid');
      update profiles set role='teacher' where id in ('${teacher}','${other}');
      insert into modules(slug,title,difficulty,topic_order,question_count) values('test','Test','Intermediate',99,2);`);
    const moduleId = await scalar(`select id from modules where slug='test'`);
    question = await scalar(
      `insert into questions(module_id,prompt,order_index,metadata) values($1,'2+2?',1,'{"skill":"Addition"}') returning id`,
      [moduleId]
    );
    correct = await scalar(
      `insert into question_options(question_id,option_text,order_index) values($1,'4',0) returning id`,
      [question]
    );
    await db.query(
      `insert into question_answer_keys(question_id,correct_option_id) values($1,$2)`,
      [question, correct]
    );
    const second = await scalar(
      `insert into questions(module_id,prompt,order_index) values($1,'3+3?',2) returning id`,
      [moduleId]
    );
    const option = await scalar(
      `insert into question_options(question_id,option_text,order_index) values($1,'6',0) returning id`,
      [second]
    );
    await db.query(
      `insert into question_answer_keys(question_id,correct_option_id) values($1,$2)`,
      [second, option]
    );
    await identity(teacher);
    classId = await scalar(`select classroom_action('create','{"name":"Class A"}')`);
    assignmentId = await scalar(`select classroom_action('assign',$1::jsonb)`, [
      JSON.stringify({
        classId,
        moduleId,
        title: "Assignment",
        limit: 1,
        feedback: "teacher_release"
      })
    ]);
  }, 60000);
  afterAll(async () => {
    await db?.close();
  });
  it("denies teachers access to another teacher class and forbids learner-created classes", async () => {
    await identity(other);
    expect((await db.query("select * from classes")).rows).toHaveLength(0);
    await expect(
      db.query(`select classroom_action('rotate',$1::jsonb)`, [JSON.stringify({ classId })])
    ).rejects.toThrow("Class access denied");
    await identity(learner);
    await expect(db.query(`select classroom_action('create','{"name":"Bad"}')`)).rejects.toThrow(
      "Teacher access required"
    );
  });
  it("joins only with a valid invitation and hides classmates", async () => {
    await identity(teacher);
    const code = await scalar("select invite_code from classes where id=$1", [classId]);
    await identity(learner);
    await db.query(`select classroom_action('join',$1::jsonb)`, [JSON.stringify({ code })]);
    expect((await db.query("select * from classes")).rows).toHaveLength(1);
    await identity(stranger);
    expect((await db.query("select * from assignments")).rows).toHaveLength(0);
    await expect(
      db.query(`select quiz_session_action(gen_random_uuid(),'test',$1,'start')`, [assignmentId])
    ).rejects.toThrow("Assignment access denied");
  });
  it("records session start, rejects foreign options and saves exactly one score for retries", async () => {
    await identity(learner);
    sessionId = await scalar("select gen_random_uuid()");
    await db.query(`select quiz_session_action($1,'test',$2,'start')`, [sessionId, assignmentId]);
    await expect(
      db.query(`select finish_quiz($1,'test',$2::jsonb)`, [
        sessionId,
        JSON.stringify([{ questionId: question, selectedOptionId: teacher }])
      ])
    ).rejects.toThrow("Invalid question or option");
    const answers = JSON.stringify([{ questionId: question, selectedOptionId: correct }]);
    attemptId = await scalar(`select finish_quiz($1,'test',$2::jsonb)`, [sessionId, answers]);
    expect(await scalar(`select finish_quiz($1,'test',$2::jsonb)`, [sessionId, "[]"])).toBe(
      attemptId
    );
    expect((await db.query("select * from attempts")).rows).toHaveLength(1);
    expect(await scalar("select score_raw::text from attempts where id=$1", [attemptId])).toBe("1");
    expect(await scalar("select score_total::text from attempts where id=$1", [attemptId])).toBe(
      "2"
    );
    expect(await scalar("select status from quiz_sessions where id=$1", [sessionId])).toBe(
      "completed"
    );
  });
  it("withholds answer keys until release, while the class teacher can inspect snapshots", async () => {
    await identity(learner);
    expect((await db.query("select * from attempt_reviews")).rows).toHaveLength(0);
    expect((await db.query("select * from attempt_answers")).rows).toHaveLength(0);
    await identity(other);
    expect((await db.query("select * from attempts")).rows).toHaveLength(0);
    expect((await db.query("select * from attempt_reviews")).rows).toHaveLength(0);
    await identity(teacher);
    expect((await db.query("select * from attempt_reviews")).rows).toHaveLength(1);
    await db.query(`select classroom_action('release',$1::jsonb)`, [
      JSON.stringify({ classId, assignmentId })
    ]);
    await identity(learner);
    expect((await db.query("select * from attempt_reviews")).rows).toHaveLength(1);
  });
  it("enforces the attempt limit across new sessions and denies changing another user session", async () => {
    await identity(stranger);
    await expect(
      db.query(`select quiz_session_action($1,'test',$2,'resume')`, [sessionId, assignmentId])
    ).rejects.toThrow("Session not found");
    await identity(learner);
    const next = await scalar("select gen_random_uuid()");
    await db.query(`select quiz_session_action($1,'test',$2,'start')`, [next, assignmentId]);
    await expect(
      db.query(`select finish_quiz($1,'test',$2::jsonb)`, [
        next,
        JSON.stringify([{ questionId: question, selectedOptionId: correct }])
      ])
    ).rejects.toThrow("Assignment attempt limit reached");
  });
  it("preserves submitted content after a question changes and rejects stale practice sessions", async () => {
    await identity(learner);
    const next = await scalar("select gen_random_uuid()");
    await db.query(`select quiz_session_action($1,'test',null,'start')`, [next]);
    await db.exec("reset role");
    await db.query(`update questions set prompt='Changed prompt' where id=$1`, [question]);
    await identity(learner);
    await expect(db.query(`select finish_quiz($1,'test','[]')`, [next])).rejects.toThrow(
      "Questions changed"
    );
    const content = await scalar("select content::text from attempt_reviews where attempt_id=$1", [
      attemptId
    ]);
    expect(content).toContain("2+2?");
    expect(content).not.toContain("Changed prompt");
  });
  it("blocks anonymous scoring, direct legacy scoring, role escalation and deletion of historical questions", async () => {
    await db.exec("reset role; grant update on profiles to authenticated;");
    await identity(learner);
    await expect(db.query(`select submit_quiz_attempt($1,'test','[]')`, [learner])).rejects.toThrow(
      /permission denied/
    );
    await expect(
      db.query(`update profiles set role='teacher' where id=$1`, [learner])
    ).rejects.toThrow("ROLE_CHANGE_REQUIRES_ADMIN");
    await db.exec("reset role;set role anon;");
    await expect(db.query(`select finish_quiz($1,'test','[]')`, [sessionId])).rejects.toThrow(
      /permission denied/
    );
    await db.exec("reset role;");
    await expect(db.query("delete from questions where id=$1", [question])).rejects.toThrow(
      "This question has recorded attempts"
    );
  });
  it("rejects discarded sessions and keeps immediate practice reviews available to their owner only", async () => {
    await identity(learner);
    const abandoned = await scalar("select gen_random_uuid()");
    await db.query(`select quiz_session_action($1,'test',null,'start')`, [abandoned]);
    await db.query(`select quiz_session_action($1,'test',null,'abandon')`, [abandoned]);
    await expect(db.query(`select finish_quiz($1,'test','[]')`, [abandoned])).rejects.toThrow(
      "This session was discarded"
    );
    const next = await scalar("select gen_random_uuid()");
    await db.query(`select quiz_session_action($1,'test',null,'start')`, [next]);
    const practice = await scalar(`select finish_quiz($1,'test',$2::jsonb)`, [
      next,
      JSON.stringify([{ questionId: question, selectedOptionId: correct }])
    ]);
    expect(
      (await db.query("select * from attempt_reviews where attempt_id=$1", [practice])).rows
    ).toHaveLength(1);
    await identity(teacher);
    expect((await db.query("select * from attempts where id=$1", [practice])).rows).toHaveLength(0);
  });
  it("invalidates a rotated invite without removing existing members", async () => {
    await identity(teacher);
    const old = await scalar("select invite_code from classes where id=$1", [classId]);
    await db.query(`select classroom_action('rotate',$1::jsonb)`, [JSON.stringify({ classId })]);
    await identity(stranger);
    await expect(
      db.query(`select classroom_action('join',$1::jsonb)`, [JSON.stringify({ code: old })])
    ).rejects.toThrow("Invitation not found");
    await identity(learner);
    expect((await db.query("select * from classes where id=$1", [classId])).rows).toHaveLength(1);
  });
  it('claims optional score email at most once and only for its owner', async () => {
    await identity(stranger);
    expect((await db.query<{claim:boolean}>('select claim_score_email($1) as claim',[attemptId])).rows[0].claim).toBe(false);
    await identity(learner);
    expect((await db.query<{claim:boolean}>('select claim_score_email($1) as claim',[attemptId])).rows[0].claim).toBe(true);
    expect((await db.query<{claim:boolean}>('select claim_score_email($1) as claim',[attemptId])).rows[0].claim).toBe(false);
  });
});
