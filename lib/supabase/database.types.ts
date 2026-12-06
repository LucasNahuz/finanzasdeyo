export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      bill_occurrences: {
        Row: {
          bill_id: string
          created_at: string
          due_date: string
          estimated_cents: number
          id: string
          period: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bill_id: string
          created_at?: string
          due_date: string
          estimated_cents: number
          id?: string
          period: string
          status?: string
          user_id?: string
        }
        Update: {
          bill_id?: string
          created_at?: string
          due_date?: string
          estimated_cents?: number
          id?: string
          period?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_occurrences_bill_id_fkey"
            columns: ["bill_id"]
            referencedRelation: "recurring_bills"
            referencedColumns: ["id"]
          },
        ]
      }
      budgets: {
        Row: {
          category_id: string
          created_at: string
          id: string
          monthly_cents: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          monthly_cents: number
          user_id?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          monthly_cents?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_id_fkey"
            columns: ["category_id"]
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      card_statements: {
        Row: {
          card_id: string
          closing_date: string
          created_at: string
          dates_edited: boolean
          due_date: string
          id: string
          period: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          closing_date: string
          created_at?: string
          dates_edited?: boolean
          due_date: string
          id?: string
          period: string
          user_id?: string
        }
        Update: {
          card_id?: string
          closing_date?: string
          created_at?: string
          dates_edited?: boolean
          due_date?: string
          id?: string
          period?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_statements_card_id_fkey"
            columns: ["card_id"]
            referencedRelation: "credit_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          icon: string
          id: string
          kind: string
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          icon?: string
          id?: string
          kind?: string
          name: string
          sort_order?: number
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          icon?: string
          id?: string
          kind?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      credit_cards: {
        Row: {
          agreed_payment_day: number | null
          closing_day: number
          color: string
          created_at: string
          due_day: number
          holder_name: string | null
          holder_type: string
          id: string
          limit_cents: number | null
          payment_method_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agreed_payment_day?: number | null
          closing_day: number
          color?: string
          created_at?: string
          due_day: number
          holder_name?: string | null
          holder_type?: string
          id?: string
          limit_cents?: number | null
          payment_method_id: string
          user_id?: string
        }
        Update: {
          agreed_payment_day?: number | null
          closing_day?: number
          color?: string
          created_at?: string
          due_day?: number
          holder_name?: string | null
          holder_type?: string
          id?: string
          limit_cents?: number | null
          payment_method_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_cards_payment_method_id_fkey"
            columns: ["payment_method_id"]
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      debts: {
        Row: {
          closed_at: string | null
          counterparty: string
          created_at: string
          due_day: number | null
          id: string
          installment_cents: number | null
          installments_count: number | null
          installments_paid: number
          kind: string
          notes: string | null
          start_date: string | null
          total_cents: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          counterparty: string
          created_at?: string
          due_day?: number | null
          id?: string
          installment_cents?: number | null
          installments_count?: number | null
          installments_paid?: number
          kind: string
          notes?: string | null
          start_date?: string | null
          total_cents?: number | null
          user_id?: string
        }
        Update: {
          closed_at?: string | null
          counterparty?: string
          created_at?: string
          due_day?: number | null
          id?: string
          installment_cents?: number | null
          installments_count?: number | null
          installments_paid?: number
          kind?: string
          notes?: string | null
          start_date?: string | null
          total_cents?: number | null
          user_id?: string
        }
        Relationships: []
      }
      income_sources: {
        Row: {
          active: boolean
          amount_cents: number | null
          created_at: string
          id: string
          kind: string
          name: string
          pay_day: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_cents?: number | null
          created_at?: string
          id?: string
          kind: string
          name: string
          pay_day?: number | null
          user_id?: string
        }
        Update: {
          active?: boolean
          amount_cents?: number | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          pay_day?: number | null
          user_id?: string
        }
        Relationships: []
      }
      installments: {
        Row: {
          amount_cents: number
          consumption_month: string
          created_at: string
          id: string
          number: number
          statement_id: string
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          consumption_month: string
          created_at?: string
          id?: string
          number: number
          statement_id: string
          transaction_id: string
          user_id?: string
        }
        Update: {
          amount_cents?: number
          consumption_month?: string
          created_at?: string
          id?: string
          number?: number
          statement_id?: string
          transaction_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "installments_statement_id_fkey"
            columns: ["statement_id"]
            referencedRelation: "card_statements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installments_statement_id_fkey"
            columns: ["statement_id"]
            referencedRelation: "statement_totals"
            referencedColumns: ["statement_id"]
          },
          {
            foreignKeyName: "installments_transaction_id_fkey"
            columns: ["transaction_id"]
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_log: {
        Row: {
          id: string
          key: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          sent_at?: string
          user_id?: string
        }
        Update: {
          id?: string
          key?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_methods: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          name: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name: string
          type: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      recurring_bills: {
        Row: {
          active: boolean
          anchor_month: string
          category_id: string
          created_at: string
          due_day: number
          estimated_cents: number
          frequency: string
          id: string
          name: string
          payment_method_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          anchor_month: string
          category_id: string
          created_at?: string
          due_day: number
          estimated_cents: number
          frequency?: string
          id?: string
          name: string
          payment_method_id?: string | null
          user_id?: string
        }
        Update: {
          active?: boolean
          anchor_month?: string
          category_id?: string
          created_at?: string
          due_day?: number
          estimated_cents?: number
          frequency?: string
          id?: string
          name?: string
          payment_method_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_bills_category_id_fkey"
            columns: ["category_id"]
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_bills_payment_method_id_fkey"
            columns: ["payment_method_id"]
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      rent_adjustments: {
        Row: {
          contract_id: string
          created_at: string
          effective_date: string
          id: string
          new_cents: number
          previous_cents: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          effective_date: string
          id?: string
          new_cents: number
          previous_cents: number
          user_id?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          effective_date?: string
          id?: string
          new_cents?: number
          previous_cents?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rent_adjustments_contract_id_fkey"
            columns: ["contract_id"]
            referencedRelation: "rent_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      rent_contracts: {
        Row: {
          adjust_every_months: number
          bill_id: string
          created_at: string
          duration_months: number
          id: string
          index_name: string | null
          next_adjustment_date: string | null
          start_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          adjust_every_months: number
          bill_id: string
          created_at?: string
          duration_months: number
          id?: string
          index_name?: string | null
          next_adjustment_date?: string | null
          start_date: string
          user_id?: string
        }
        Update: {
          adjust_every_months?: number
          bill_id?: string
          created_at?: string
          duration_months?: number
          id?: string
          index_name?: string | null
          next_adjustment_date?: string | null
          start_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rent_contracts_bill_id_fkey"
            columns: ["bill_id"]
            referencedRelation: "recurring_bills"
            referencedColumns: ["id"]
          },
        ]
      }
      savings_goals: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          monthly_contribution_cents: number
          name: string
          target_cents: number
          target_date: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          monthly_contribution_cents?: number
          name: string
          target_cents: number
          target_date?: string | null
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          monthly_contribution_cents?: number
          name?: string
          target_cents?: number
          target_date?: string | null
          user_id?: string
        }
        Relationships: []
      }
      statement_charges: {
        Row: {
          amount_cents: number
          created_at: string
          description: string | null
          id: string
          kind: string
          statement_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          description?: string | null
          id?: string
          kind: string
          statement_id: string
          user_id?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          description?: string | null
          id?: string
          kind?: string
          statement_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "statement_charges_statement_id_fkey"
            columns: ["statement_id"]
            referencedRelation: "card_statements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "statement_charges_statement_id_fkey"
            columns: ["statement_id"]
            referencedRelation: "statement_totals"
            referencedColumns: ["statement_id"]
          },
        ]
      }
      transactions: {
        Row: {
          amount_cents: number
          bill_occurrence_id: string | null
          category_id: string | null
          created_at: string
          date: string
          debt_id: string | null
          description: string | null
          first_installment_number: number | null
          id: string
          income_source_id: string | null
          installments_count: number | null
          kind: string
          payment_method_id: string | null
          savings_goal_id: string | null
          statement_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          bill_occurrence_id?: string | null
          category_id?: string | null
          created_at?: string
          date: string
          debt_id?: string | null
          description?: string | null
          first_installment_number?: number | null
          id?: string
          income_source_id?: string | null
          installments_count?: number | null
          kind: string
          payment_method_id?: string | null
          savings_goal_id?: string | null
          statement_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount_cents?: number
          bill_occurrence_id?: string | null
          category_id?: string | null
          created_at?: string
          date?: string
          debt_id?: string | null
          description?: string | null
          first_installment_number?: number | null
          id?: string
          income_source_id?: string | null
          installments_count?: number | null
          kind?: string
          payment_method_id?: string | null
          savings_goal_id?: string | null
          statement_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_bill_occurrence_id_fkey"
            columns: ["bill_occurrence_id"]
            referencedRelation: "bill_occurrences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_debt_id_fkey"
            columns: ["debt_id"]
            referencedRelation: "debts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_income_source_id_fkey"
            columns: ["income_source_id"]
            referencedRelation: "income_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_payment_method_id_fkey"
            columns: ["payment_method_id"]
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_savings_goal_id_fkey"
            columns: ["savings_goal_id"]
            referencedRelation: "savings_goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_statement_id_fkey"
            columns: ["statement_id"]
            referencedRelation: "card_statements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_statement_id_fkey"
            columns: ["statement_id"]
            referencedRelation: "statement_totals"
            referencedColumns: ["statement_id"]
          },
        ]
      }
      user_settings: {
        Row: {
          created_at: string
          last_payment_method_id: string | null
          notification_prefs: NonNullable<Json>
          onboarding_completed_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          last_payment_method_id?: string | null
          notification_prefs?: NonNullable<Json>
          onboarding_completed_at?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          last_payment_method_id?: string | null
          notification_prefs?: NonNullable<Json>
          onboarding_completed_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_settings_last_payment_method_id_fkey"
            columns: ["last_payment_method_id"]
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      statement_totals: {
        Row: {
          card_id: string | null
          charges_cents: number | null
          installments_cents: number | null
          paid_cents: number | null
          statement_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          card_id?: string | null
          charges_cents?: never
          installments_cents?: never
          paid_cents?: never
          statement_id?: string | null
          user_id?: string | null
        }
        Update: {
          card_id?: string | null
          charges_cents?: never
          installments_cents?: never
          paid_cents?: never
          statement_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "card_statements_card_id_fkey"
            columns: ["card_id"]
            referencedRelation: "credit_cards"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      bootstrap_user: { Args: Record<PropertyKey, never>; Returns: undefined }
      create_credit_card: {
        Args: {
          p_agreed_payment_day: number
          p_closing_day: number
          p_color: string
          p_due_day: number
          p_holder_name: string
          p_holder_type: string
          p_limit_cents: number
          p_name: string
        }
        Returns: string
      }
      reset_user_data: { Args: Record<PropertyKey, never>; Returns: undefined }
      save_card_purchase: {
        Args: {
          p_amount_cents: number
          p_bill_occurrence_id: string
          p_category_id: string
          p_date: string
          p_description: string
          p_first_installment_number: number
          p_installments: Json
          p_payment_method_id: string
          p_replace_id: string
        }
        Returns: string
      }
      update_statement_dates: {
        Args: {
          p_closing_date: string
          p_due_date: string
          p_moves: Json
          p_statement_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
