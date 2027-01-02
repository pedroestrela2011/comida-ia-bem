import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { XP_VALUES } from './levels';

const user = '00000000-0000-0000-0000-000000000001';
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE ROLE anon;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${user}'::uuid $$;
    CREATE FUNCTION public.has_role(uuid, public.app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
  `);
  await db.exec(`
    CREATE FUNCTION public.has_plan_access(uuid, text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY, gamificacao_ativa boolean NOT NULL DEFAULT true);
    CREATE TABLE public.progress_records(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, peso numeric);
    CREATE TABLE public.pdf_downloads(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, tipo text NOT NULL);
    CREATE TABLE public.activity_receipts(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL,
      action text NOT NULL,
      source_key text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      xp_awarded_at timestamptz,
      daily_recorded_at timestamptz,
      CONSTRAINT activity_receipts_user_action_source_unique UNIQUE(user_id, action, source_key)
    );
    CREATE TABLE public.user_xp(
      user_id uuid PRIMARY KEY,
      total_xp integer NOT NULL DEFAULT 0,
      current_streak integer NOT NULL DEFAULT 0,
      longest_streak integer NOT NULL DEFAULT 0,
      last_action_date date,
      streak_shield_available boolean NOT NULL DEFAULT true,
      shield_month text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE public.xp_events(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL,
      action_type text NOT NULL,
      xp_amount integer NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}',
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE FUNCTION public.ensure_user_xp() RETURNS public.user_xp LANGUAGE plpgsql AS $$
      DECLARE row_result public.user_xp;
      BEGIN
        INSERT INTO public.user_xp(user_id) VALUES(auth.uid()) ON CONFLICT(user_id) DO NOTHING;
        SELECT * INTO row_result FROM public.user_xp WHERE user_id = auth.uid();
        RETURN row_result;
      END;
    $$;
    INSERT INTO public.profiles(user_id) VALUES('${user}');
  `);
  await db.exec(readFileSync('drizzle/migrations/0014_disable_unverifiable_pdf_rewards.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0018_require_meaningful_progress_for_rewards.sql', 'utf8'));
}, 30000);

afterAll(async () => { await db.close(); });

it('does not expose PDF as an XP action', () => {
  expect('pdf' in XP_VALUES).toBe(false);
});

it('does not convert a caller-created PDF download into a reward receipt', async () => {
  await db.exec(`INSERT INTO public.pdf_downloads(user_id, tipo) VALUES('${user}', 'receita')`);
  await db.exec(`SELECT public.sync_activity_receipts('${user}')`);
  const result = await db.query<{ count: number }>(`SELECT count(*)::int AS count FROM public.activity_receipts WHERE action = 'pdf'`);
  expect(result.rows[0].count).toBe(0);
});

it('rejects PDF XP without creating reward history', async () => {
  await expect(db.exec(`SELECT public.award_xp('pdf', '{}'::jsonb)`)).rejects.toThrow('Ação de XP inválida');
  const result = await db.query<{ count: number }>(`SELECT count(*)::int AS count FROM public.xp_events WHERE action_type = 'pdf'`);
  expect(result.rows[0].count).toBe(0);
});

it('rejects empty progress records before they can produce rewards', async () => {
  await expect(db.exec(`INSERT INTO public.progress_records(user_id) VALUES('${user}')`)).rejects.toThrow('progress_records_valid_weight');
  const result = await db.query<{ count: number }>(`SELECT count(*)::int AS count FROM public.activity_receipts WHERE action = 'progresso'`);
  expect(result.rows[0].count).toBe(0);
});

it('keeps confirmed progress rewards working', async () => {
  await db.exec(`INSERT INTO public.progress_records(user_id, peso) VALUES('${user}', 70)`);
  const result = await db.query<{ total_xp: number }>(`SELECT (public.award_xp('progresso', '{}'::jsonb)).total_xp AS total_xp`);
  expect(result.rows[0].total_xp).toBe(20);
});
