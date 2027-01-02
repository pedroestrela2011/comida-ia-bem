export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activity_receipts: {
        Row: {
          action: string
          created_at: string
          daily_recorded_at: string | null
          id: string
          source_key: string
          user_id: string
          xp_awarded_at: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          daily_recorded_at?: string | null
          id?: string
          source_key: string
          user_id: string
          xp_awarded_at?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          daily_recorded_at?: string | null
          id?: string
          source_key?: string
          user_id?: string
          xp_awarded_at?: string | null
        }
        Relationships: []
      }
      adapted_diets: {
        Row: {
          compatibilidade: number | null
          created_at: string
          id: string
          personalization: NonNullable<Json>
          resultado: NonNullable<Json>
          source_type: string
          titulo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          compatibilidade?: number | null
          created_at?: string
          id?: string
          personalization?: NonNullable<Json>
          resultado: NonNullable<Json>
          source_type: string
          titulo?: string
          user_id: string
        }
        Update: {
          compatibilidade?: number | null
          created_at?: string
          id?: string
          personalization?: NonNullable<Json>
          resultado?: NonNullable<Json>
          source_type?: string
          titulo?: string
          user_id?: string
        }
        Relationships: []
      }
      age_verifications: {
        Row: {
          declared_birth_date: string | null
          requested_at: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
          verified_birth_date: string | null
        }
        ComputedFields: never
        Insert: {
          declared_birth_date?: string | null
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
          verified_birth_date?: string | null
        }
        Update: {
          declared_birth_date?: string | null
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
          verified_birth_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "age_verifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      cardapios_salvos: {
        Row: {
          created_at: string
          dados: NonNullable<Json>
          id: string
          tipo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dados: NonNullable<Json>
          id?: string
          tipo?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dados?: NonNullable<Json>
          id?: string
          tipo?: string
          user_id?: string
        }
        Relationships: []
      }
      chatbot_usage: {
        Row: {
          count: number
          created_at: string
          id: string
          updated_at: string
          usage_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          created_at?: string
          id?: string
          updated_at?: string
          usage_date?: string
          user_id: string
        }
        Update: {
          count?: number
          created_at?: string
          id?: string
          updated_at?: string
          usage_date?: string
          user_id?: string
        }
        Relationships: []
      }
      compliance_audit_logs: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      daily_actions: {
        Row: {
          action_date: string
          action_type: string
          created_at: string
          id: string
          metadata: Json | null
          points: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_date?: string
          action_type: string
          created_at?: string
          id?: string
          metadata?: Json | null
          points?: number
          user_id: string
        }
        Update: {
          action_date?: string
          action_type?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          points?: number
          user_id?: string
        }
        Relationships: []
      }
      daily_scores: {
        Row: {
          analisador_points: number
          cardapio_points: number
          consistencia_points: number
          created_at: string
          exercicio_points: number
          id: string
          progresso_points: number
          score_date: string
          streak: number
          total_score: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analisador_points?: number
          cardapio_points?: number
          consistencia_points?: number
          created_at?: string
          exercicio_points?: number
          id?: string
          progresso_points?: number
          score_date?: string
          streak?: number
          total_score?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          analisador_points?: number
          cardapio_points?: number
          consistencia_points?: number
          created_at?: string
          exercicio_points?: number
          id?: string
          progresso_points?: number
          score_date?: string
          streak?: number
          total_score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      favorite_recipes: {
        Row: {
          created_at: string
          dados: NonNullable<Json>
          id: string
          nome: string
          origem: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dados: NonNullable<Json>
          id?: string
          nome: string
          origem?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dados?: NonNullable<Json>
          id?: string
          nome?: string
          origem?: string
          user_id?: string
        }
        Relationships: []
      }
      food_tracking_days: {
        Row: {
          created_at: string
          day_date: string
          finalized: boolean
          finalized_at: string | null
          id: string
          meals: NonNullable<Json>
          updated_at: string
          user_id: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_date: string
          finalized?: boolean
          finalized_at?: string | null
          id?: string
          meals?: NonNullable<Json>
          updated_at?: string
          user_id: string
          week_id: string
        }
        Update: {
          created_at?: string
          day_date?: string
          finalized?: boolean
          finalized_at?: string | null
          id?: string
          meals?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_tracking_days_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "food_tracking_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      food_tracking_weeks: {
        Row: {
          cardapio_id: string | null
          cardapio_snapshot: NonNullable<Json>
          created_at: string
          id: string
          timezone: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          cardapio_id?: string | null
          cardapio_snapshot: NonNullable<Json>
          created_at?: string
          id?: string
          timezone?: string
          user_id: string
          week_start: string
        }
        Update: {
          cardapio_id?: string | null
          cardapio_snapshot?: NonNullable<Json>
          created_at?: string
          id?: string
          timezone?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      guardian_checkout_requests: {
        Row: {
          beneficiary_user_id: string
          created_at: string
          expires_at: string
          guardian_email: string | null
          guardian_name: string | null
          id: string
          status: string
          stripe_checkout_session_id: string | null
          stripe_customer_id: string | null
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_user_id: string
          created_at?: string
          expires_at: string
          guardian_email?: string | null
          guardian_name?: string | null
          id?: string
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          token_hash: string
          updated_at?: string
        }
        Update: {
          beneficiary_user_id?: string
          created_at?: string
          expires_at?: string
          guardian_email?: string | null
          guardian_name?: string | null
          id?: string
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          token_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      health_data_consent_requests: {
        Row: {
          accepted_at: string | null
          beneficiary_user_id: string
          created_at: string
          expires_at: string
          guardian_email: string | null
          guardian_name: string | null
          guardian_relationship: string | null
          guardian_user_id: string | null
          id: string
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          beneficiary_user_id: string
          created_at?: string
          expires_at: string
          guardian_email?: string | null
          guardian_name?: string | null
          guardian_relationship?: string | null
          guardian_user_id?: string | null
          id?: string
          status?: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          beneficiary_user_id?: string
          created_at?: string
          expires_at?: string
          guardian_email?: string | null
          guardian_name?: string | null
          guardian_relationship?: string | null
          guardian_user_id?: string | null
          id?: string
          status?: string
          token_hash?: string
        }
        Relationships: []
      }
      health_data_consents: {
        Row: {
          authorization_type: string
          consent_text: string
          declaration_context: string
          granted_at: string
          guardian_email: string | null
          guardian_name: string | null
          guardian_relationship: string | null
          guardian_user_id: string | null
          id: string
          policy_version: string
          purpose: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          authorization_type?: string
          consent_text: string
          declaration_context?: string
          granted_at?: string
          guardian_email?: string | null
          guardian_name?: string | null
          guardian_relationship?: string | null
          guardian_user_id?: string | null
          id?: string
          policy_version: string
          purpose: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          authorization_type?: string
          consent_text?: string
          declaration_context?: string
          granted_at?: string
          guardian_email?: string | null
          guardian_name?: string | null
          guardian_relationship?: string | null
          guardian_user_id?: string | null
          id?: string
          policy_version?: string
          purpose?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      menu_creations: {
        Row: {
          created_at: string
          id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          user_id?: string
        }
        Relationships: []
      }
      pdf_downloads: {
        Row: {
          created_at: string
          id: string
          tipo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          tipo?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          tipo?: string
          user_id?: string
        }
        Relationships: []
      }
      premium_assistant_usage: {
        Row: {
          count: number
          created_at: string
          id: string
          updated_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          count?: number
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      privacy_policy_versions: {
        Row: {
          created_at: string
          effective_at: string
          id: string
          summary: string
          version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          effective_at: string
          id?: string
          summary: string
          version: string
        }
        Update: {
          created_at?: string
          effective_at?: string
          id?: string
          summary?: string
          version?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          alergias: string | null
          altura_cm: number | null
          avatar_url: string | null
          condicoes_outras: string | null
          condicoes_saude: string[] | null
          created_at: string
          data_nascimento: string | null
          gamificacao_ativa: boolean
          gamificacao_onboarded: boolean
          id: string
          idioma: string | null
          imc: number | null
          nivel_atividade: string | null
          nome: string
          notificacoes_score: boolean
          objetivo: string | null
          onboarding_completo: boolean | null
          pais: string | null
          peso_kg: number | null
          plano: string
          refeicoes_dia: number | null
          restricoes_alimentares: string[] | null
          subscription_active: boolean
          tema: string
          trial_ends_at: string | null
          two_fa_enabled: boolean
          unidade_altura: string | null
          unidade_peso: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alergias?: string | null
          altura_cm?: number | null
          avatar_url?: string | null
          condicoes_outras?: string | null
          condicoes_saude?: string[] | null
          created_at?: string
          data_nascimento?: string | null
          gamificacao_ativa?: boolean
          gamificacao_onboarded?: boolean
          id?: string
          idioma?: string | null
          imc?: number | null
          nivel_atividade?: string | null
          nome: string
          notificacoes_score?: boolean
          objetivo?: string | null
          onboarding_completo?: boolean | null
          pais?: string | null
          peso_kg?: number | null
          plano?: string
          refeicoes_dia?: number | null
          restricoes_alimentares?: string[] | null
          subscription_active?: boolean
          tema?: string
          trial_ends_at?: string | null
          two_fa_enabled?: boolean
          unidade_altura?: string | null
          unidade_peso?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          alergias?: string | null
          altura_cm?: number | null
          avatar_url?: string | null
          condicoes_outras?: string | null
          condicoes_saude?: string[] | null
          created_at?: string
          data_nascimento?: string | null
          gamificacao_ativa?: boolean
          gamificacao_onboarded?: boolean
          id?: string
          idioma?: string | null
          imc?: number | null
          nivel_atividade?: string | null
          nome?: string
          notificacoes_score?: boolean
          objetivo?: string | null
          onboarding_completo?: boolean | null
          pais?: string | null
          peso_kg?: number | null
          plano?: string
          refeicoes_dia?: number | null
          restricoes_alimentares?: string[] | null
          subscription_active?: boolean
          tema?: string
          trial_ends_at?: string | null
          two_fa_enabled?: boolean
          unidade_altura?: string | null
          unidade_peso?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      progress_records: {
        Row: {
          braco: number | null
          cintura: number | null
          created_at: string
          frequencia_exercicios: number | null
          id: string
          nivel_energia: string
          observacoes: string | null
          perna: number | null
          peso: number | null
          quadril: number | null
          qualidade_sono: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          braco?: number | null
          cintura?: number | null
          created_at?: string
          frequencia_exercicios?: number | null
          id?: string
          nivel_energia?: string
          observacoes?: string | null
          perna?: number | null
          peso?: number | null
          quadril?: number | null
          qualidade_sono?: string
          user_id: string
        }
        Update: {
          braco?: number | null
          cintura?: number | null
          created_at?: string
          frequencia_exercicios?: number | null
          id?: string
          nivel_energia?: string
          observacoes?: string | null
          perna?: number | null
          peso?: number | null
          quadril?: number | null
          qualidade_sono?: string
          user_id?: string
        }
        Relationships: []
      }
      recipe_question_events: {
        Row: {
          created_at: string
          id: string
          recipe_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recipe_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          recipe_key?: string
          user_id?: string
        }
        Relationships: []
      }
      recipe_question_usage: {
        Row: {
          count: number
          recipe_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          recipe_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          count?: number
          recipe_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      shared_recipes: {
        Row: {
          created_at: string
          dados: NonNullable<Json>
          id: string
          nome: string
          read: boolean
          recipient_id: string
          sender_email: string | null
          sender_id: string
          sender_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dados: NonNullable<Json>
          id?: string
          nome: string
          read?: boolean
          recipient_id: string
          sender_email?: string | null
          sender_id: string
          sender_name?: string | null
        }
        Update: {
          created_at?: string
          dados?: NonNullable<Json>
          id?: string
          nome?: string
          read?: boolean
          recipient_id?: string
          sender_email?: string | null
          sender_id?: string
          sender_name?: string | null
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          assunto: string
          created_at: string
          email: string
          id: string
          mensagem: string
          nome: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          assunto: string
          created_at?: string
          email: string
          id?: string
          mensagem: string
          nome: string
          status?: string
          user_id?: string | null
        }
        Update: {
          assunto?: string
          created_at?: string
          email?: string
          id?: string
          mensagem?: string
          nome?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      user_achievements: {
        Row: {
          achievement_key: string
          id: string
          unlocked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achievement_key: string
          id?: string
          unlocked_at?: string
          user_id: string
        }
        Update: {
          achievement_key?: string
          id?: string
          unlocked_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_xp: {
        Row: {
          created_at: string
          current_streak: number
          last_action_date: string | null
          longest_streak: number
          shield_month: string | null
          streak_shield_available: boolean
          total_xp: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_streak?: number
          last_action_date?: string | null
          longest_streak?: number
          shield_month?: string | null
          streak_shield_available?: boolean
          total_xp?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_streak?: number
          last_action_date?: string | null
          longest_streak?: number
          shield_month?: string | null
          streak_shield_available?: boolean
          total_xp?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      xp_events: {
        Row: {
          action_type: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          user_id: string
          xp_amount: number
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          user_id: string
          xp_amount?: number
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          user_id?: string
          xp_amount?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      award_xp: {
        Args: { p_action: string; p_metadata?: Json }
        Returns: {
          created_at: string
          current_streak: number
          last_action_date: string | null
          longest_streak: number
          shield_month: string | null
          streak_shield_available: boolean
          total_xp: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_xp"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ensure_user_xp: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          current_streak: number
          last_action_date: string | null
          longest_streak: number
          shield_month: string | null
          streak_shield_available: boolean
          total_xp: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_xp"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      has_plan_access: {
        Args: { _required_plan: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_valid_health_consent: { Args: { _user_id: string }; Returns: boolean }
      list_guardian_health_data_consents: {
        Args: Record<PropertyKey, never>
        Returns: {
          beneficiary_name: string
          beneficiary_user_id: string
          consent_id: string
          granted_at: string
          guardian_relationship: string
        }[]
      }
      register_daily_action: {
        Args: { p_action: string; p_metadata?: Json }
        Returns: undefined
      }
      review_age_verification: {
        Args: {
          p_admin_id: string
          p_decision: string
          p_independent_review_confirmed: boolean
          p_target_user_id: string
          p_verified_birth_date: string
        }
        Returns: undefined
      }
      revoke_guardian_health_data_consent: {
        Args: { p_consent_id: string }
        Returns: undefined
      }
      revoke_health_data_consent: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      save_health_profile_with_consent: {
        Args: {
          p_confirm_consent?: boolean
          p_consent_text: string
          p_policy_version: string
          p_profile_data: Json
        }
        Returns: undefined
      }
      sync_activity_receipts: {
        Args: { p_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
