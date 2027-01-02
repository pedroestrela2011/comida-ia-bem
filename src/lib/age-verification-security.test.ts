import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

const user = '00000000-0000-0000-0000-000000000001';
const admin = '00000000-0000-0000-0000-000000000002';
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE ROLE anon;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$
      SELECT NULLIF(current_setting('test.user_id', true), '')::uuid
    $$;
    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
    CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
    CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
      RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
      BEGIN
        IF auth.uid() IS NULL OR _user_id IS NULL OR _user_id <> auth.uid() THEN RETURN false; END IF;
        RETURN EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
      END;
    $$;
    CREATE TABLE public.profiles (
      user_id uuid PRIMARY KEY,
      nome text,
      data_nascimento date,
      pais text,
      plano text NOT NULL DEFAULT 'essencial',
      trial_ends_at timestamptz,
      subscription_active boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      peso_kg numeric,
      altura_cm numeric,
      imc numeric,
      objetivo text,
      nivel_atividade text,
      refeicoes_dia integer,
      restricoes_alimentares text[],
      alergias text,
      condicoes_saude text[],
      condicoes_outras text,
      unidade_peso text,
      unidade_altura text,
      idioma text,
      onboarding_completo boolean
    );
    CREATE TABLE public.health_data_consents (
      user_id uuid,
      revoked_at timestamptz,
      authorization_type text,
      guardian_user_id uuid,
      guardian_relationship text,
      policy_version text,
      purpose text,
      consent_text text,
      declaration_context text
    );
    CREATE TABLE public.compliance_audit_logs (user_id uuid, event_type text, details jsonb);
    CREATE TABLE auth.users (id uuid PRIMARY KEY, raw_user_meta_data jsonb);
  `);
  await db.exec(readFileSync('drizzle/migrations/0015_require_independent_age_verification.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0016_restrict_age_verification_grants.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0017_remove_mandatory_age_review.sql', 'utf8'));
  await db.exec(`
    CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  `);
}, 30000);

afterAll(async () => { await db.close(); });

it('does not grant clients write privileges on age verification', async () => {
  const result = await db.query<{ can_write: boolean }>(`
    SELECT has_table_privilege('authenticated', 'public.age_verifications', 'UPDATE')
      OR has_table_privilege('authenticated', 'public.age_verifications', 'INSERT')
      OR has_table_privilege('authenticated', 'public.age_verifications', 'DELETE') AS can_write
  `);
  expect(result.rows[0].can_write).toBe(false);
});

it('uses the declared adult birth date and grants seven days without manual review', async () => {
  await db.query(`INSERT INTO auth.users (id, raw_user_meta_data) VALUES ($1, $2::jsonb)`,
    [user, JSON.stringify({ nome: 'Teste', data_nascimento: '1990-01-01', pais: 'Brasil' })]);
  const result = await db.query<{birth: string; trial_days: number; reviews: number}>(`
    SELECT data_nascimento::text AS birth,
      EXTRACT(EPOCH FROM (trial_ends_at - now())) / 86400 AS trial_days,
      (SELECT count(*)::integer FROM public.age_verifications WHERE user_id = '${user}') AS reviews
    FROM public.profiles WHERE user_id = '${user}'
  `);
  expect(result.rows[0].birth).toBe('1990-01-01');
  expect(Number(result.rows[0].trial_days)).toBeCloseTo(7, 2);
  expect(result.rows[0].reviews).toBe(0);
});

it('still requires explicit health consent but does not require an age reviewer', async () => {
  await db.exec(`SET ROLE authenticated; SET test.user_id = '${user}'`);
  await expect(db.query(`SELECT public.save_health_profile_with_consent('{}'::jsonb, 'v1', 'texto', false)`))
    .rejects.toThrow(/autorização válida/i);
  await db.query(`SELECT public.save_health_profile_with_consent('{}'::jsonb, 'v1', 'texto', true)`);
  const consent = await db.query<{valid: boolean}>(`SELECT public.has_valid_health_consent('${user}') AS valid`);
  expect(consent.rows[0].valid).toBe(true);
  await db.exec('RESET ROLE');
});

it('does not let a minor grant self-consent or receive an adult trial', async () => {
  const minor = '00000000-0000-0000-0000-000000000003';
  await db.query(`INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,jsonb_build_object('data_nascimento',(current_date - interval '15 years')::date::text))`, [minor]);
  const trial = await db.query<{trial: string | null}>(`SELECT trial_ends_at AS trial FROM public.profiles WHERE user_id = '${minor}'`);
  expect(trial.rows[0].trial).toBeNull();
  await db.exec(`SET ROLE authenticated; SET test.user_id = '${minor}'`);
  await expect(db.query(`SELECT public.save_health_profile_with_consent('{}'::jsonb,'v1','texto',true)`))
    .rejects.toThrow(/responsável/i);
  await db.exec('RESET ROLE');
});

it('keeps plan access restricted to paid accounts without requiring review status', async () => {
  await db.exec(`SET test.user_id = '${user}'`);
  const unpaid = await db.query<{allowed: boolean}>(`SELECT public.has_plan_access('${user}','essencial') AS allowed`);
  expect(unpaid.rows[0].allowed).toBe(false);
  await db.exec(`UPDATE public.profiles SET subscription_active = true WHERE user_id = '${user}';
    INSERT INTO public.age_verifications(user_id,status,declared_birth_date) VALUES('${user}','pending','1990-01-01')`);
  const paid = await db.query<{allowed: boolean}>(`SELECT public.has_plan_access('${user}','essencial') AS allowed`);
  expect(paid.rows[0].allowed).toBe(true);
  await db.exec(`SET test.user_id = '${admin}'`);
  const other = await db.query<{allowed: boolean}>(`SELECT public.has_plan_access('${user}','essencial') AS allowed`);
  expect(other.rows[0].allowed).toBe(false);
});

it('disables the retired manual review operation', async () => {
  await expect(db.query(`SELECT public.review_age_verification('${user}','approve','1990-01-01','${admin}',true)`))
    .rejects.toThrow(/desativada/i);
});
