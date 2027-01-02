// Exercise the production SQL against an isolated PostgreSQL engine.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';

const user = '00000000-0000-0000-0000-000000000001';
let db: PGlite;
beforeAll(async () => {
 db = new PGlite();
 await db.exec(`
 CREATE ROLE authenticated; CREATE ROLE anon;
 CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${user}'::uuid $$;
 CREATE FUNCTION public.has_plan_access(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.plan',true) IN ('equilibrio','performance') $$;
 CREATE TABLE adapted_diets(user_id uuid);
 ALTER TABLE adapted_diets ENABLE ROW LEVEL SECURITY;
 GRANT SELECT,INSERT,UPDATE,DELETE ON adapted_diets TO authenticated;
 CREATE POLICY "Users manage own adapted diets" ON adapted_diets FOR ALL USING(auth.uid()=user_id);
 CREATE TABLE shared_recipes(sender_id uuid,recipient_id uuid,read boolean);
 GRANT SELECT,UPDATE ON shared_recipes TO authenticated;
 CREATE TABLE pdf_downloads(user_id uuid,created_at timestamptz);
 CREATE TABLE profiles(user_id uuid,peso_kg numeric,altura_cm numeric,imc numeric,objetivo text,nivel_atividade text,refeicoes_dia integer,restricoes_alimentares text[],alergias text,condicoes_saude text[],condicoes_outras text,onboarding_completo boolean);
 CREATE TABLE health_data_consents(user_id uuid,revoked_at timestamptz);
 CREATE TABLE progress_records(user_id uuid);
 CREATE TABLE compliance_audit_logs(user_id uuid,event_type text);
 GRANT USAGE ON SCHEMA auth TO authenticated;
 INSERT INTO adapted_diets VALUES ('${user}');
 INSERT INTO profiles(user_id,peso_kg) VALUES ('${user}',70);
 INSERT INTO health_data_consents VALUES ('${user}',NULL);
 `);
 await db.exec(readFileSync('drizzle/migrations/0013_secure_selected_access_and_replay.sql','utf8'));
}, 30000);
afterAll(async () => { await db.close(); });

it('requires a qualifying plan to read saved adapted diets', async () => {
 await db.exec("SET ROLE authenticated; SET test.plan='essencial'");
 expect((await db.query('SELECT * FROM adapted_diets')).rows).toHaveLength(0);
 await db.exec("SET test.plan='equilibrio'");
 expect((await db.query('SELECT * FROM adapted_diets')).rows).toHaveLength(1);
 await db.exec('RESET ROLE');
});
it('allows marking read but forbids changing shared recipe ownership', async () => {
 const result = await db.query<{allowed:boolean,forbidden:boolean}>(`SELECT has_column_privilege('authenticated','shared_recipes','read','UPDATE') AS allowed, has_column_privilege('authenticated','shared_recipes','sender_id','UPDATE') OR has_column_privilege('authenticated','shared_recipes','recipient_id','UPDATE') AS forbidden`);
 expect(result.rows[0]).toEqual({allowed:true,forbidden:false});
});
it('ignores a caller supplied backdated PDF timestamp', async () => {
 await db.exec(`INSERT INTO pdf_downloads VALUES ('${user}','2000-01-01')`);
 const result = await db.query<{current:boolean}>("SELECT created_at >= now() - interval '1 minute' AS current FROM pdf_downloads");
 expect(result.rows[0].current).toBe(true);
});
it('records consent withdrawal only once while clearing health data', async () => {
 await db.exec('SELECT revoke_health_data_consent(); SELECT revoke_health_data_consent();');
 expect((await db.query('SELECT * FROM compliance_audit_logs')).rows).toHaveLength(1);
 expect((await db.query<{peso_kg:null}>('SELECT peso_kg FROM profiles')).rows[0].peso_kg).toBeNull();
});
