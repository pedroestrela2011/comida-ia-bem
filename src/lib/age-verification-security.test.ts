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

it('creates a pending verification without granting a trial or storing a verified birth date', async () => {
  await db.query(
    `INSERT INTO auth.users (id, raw_user_meta_data) VALUES ($1, $2::jsonb)`,
    [user, JSON.stringify({ nome: 'Teste', data_nascimento: '1990-01-01', pais: 'Brasil' })],
  );
  const result = await db.query<{
    profile_birth: string | null;
    trial: string | null;
    status: string;
    declared: string;
  }>(`
    SELECT p.data_nascimento AS profile_birth, p.trial_ends_at AS trial,
      a.status, a.declared_birth_date::text AS declared
    FROM public.profiles p JOIN public.age_verifications a ON a.user_id = p.user_id
    WHERE p.user_id = '${user}'
  `);
  expect(result.rows[0].profile_birth).toBeNull();
  expect(result.rows[0].trial).toBeNull();
  expect(result.rows[0].status).toBe('pending');
  expect(result.rows[0].declared).toBe('1990-01-01');
});

it('rejects self-consent while the claimed adult age is still pending', async () => {
  await db.exec(`SET ROLE authenticated; SET test.user_id = '${user}'`);
  await expect(db.query(`
    SELECT public.save_health_profile_with_consent('{}'::jsonb, 'v1', 'texto', true)
  `)).rejects.toThrow(/idade precisa ser confirmada/i);
  await db.exec('RESET ROLE');
});

it('does not allow an administrator to approve their own account', async () => {
  await expect(db.query(`
    SELECT public.review_age_verification('${user}', 'approve', '1990-01-01', '${user}', true)
  `)).rejects.toThrow(/própria idade/i);
});

it('lets a different administrator approve age and then permits adult self-consent', async () => {
  await db.query(`INSERT INTO public.user_roles (user_id, role) VALUES ('${admin}', 'admin')`);
  await db.query(`
    SELECT public.review_age_verification('${user}', 'approve', '1990-01-01', '${admin}', true)
  `);
  const approved = await db.query<{ status: string; birth: string; trial: string | null }>(`
    SELECT a.status, a.verified_birth_date::text AS birth, p.trial_ends_at::text AS trial
    FROM public.age_verifications a JOIN public.profiles p ON p.user_id = a.user_id
    WHERE a.user_id = '${user}'
  `);
  expect(approved.rows[0].status).toBe('approved');
  expect(approved.rows[0].birth).toBe('1990-01-01');
  expect(approved.rows[0].trial).not.toBeNull();

  await db.exec(`SET ROLE authenticated; SET test.user_id = '${user}'`);
  await db.query(`SELECT public.save_health_profile_with_consent('{}'::jsonb, 'v1', 'texto', true)`);
  await db.exec('RESET ROLE');
  const consent = await db.query<{ authorization_type: string }>(`
    SELECT authorization_type FROM public.health_data_consents WHERE user_id = '${user}'
  `);
  expect(consent.rows[0].authorization_type).toBe('self');
});
