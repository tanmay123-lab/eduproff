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
      certificates: {
        Row: {
          ai_evidence: Json | null
          certificate_code: string | null
          certificate_url: string | null
          created_at: string
          file_sha256: string | null
          id: string
          issue_date: string | null
          issuer: string
          title: string
          trust_score: number
          updated_at: string
          user_id: string
          verification_message: string | null
          verification_status: string
          verified_at: string | null
        }
        Insert: {
          ai_evidence?: Json | null
          certificate_code?: string | null
          certificate_url?: string | null
          created_at?: string
          file_sha256?: string | null
          id?: string
          issue_date?: string | null
          issuer: string
          title: string
          trust_score?: number
          updated_at?: string
          user_id: string
          verification_message?: string | null
          verification_status?: string
          verified_at?: string | null
        }
        Update: {
          ai_evidence?: Json | null
          certificate_code?: string | null
          certificate_url?: string | null
          created_at?: string
          file_sha256?: string | null
          id?: string
          issue_date?: string | null
          issuer?: string
          title?: string
          trust_score?: number
          updated_at?: string
          user_id?: string
          verification_message?: string | null
          verification_status?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      issued_certificates: {
        Row: {
          certificate_id: string
          course_name: string
          document_sha256: string | null
          expires_at: string | null
          institution_id: string
          issue_date: string
          issued_at: string
          recipient_email_hash: string | null
          revocation_reason: string | null
          revoked_at: string | null
          student_name: string
        }
        Insert: {
          certificate_id: string
          course_name: string
          document_sha256?: string | null
          expires_at?: string | null
          institution_id: string
          issue_date: string
          issued_at?: string
          recipient_email_hash?: string | null
          revocation_reason?: string | null
          revoked_at?: string | null
          student_name: string
        }
        Update: {
          certificate_id?: string
          course_name?: string
          document_sha256?: string | null
          expires_at?: string | null
          institution_id?: string
          issue_date?: string
          issued_at?: string
          recipient_email_hash?: string | null
          revocation_reason?: string | null
          revoked_at?: string | null
          student_name?: string
        }
        Relationships: []
      }
      admin_audit_logs: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          details: Json | null
          id: string
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          details?: Json | null
          id?: string
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      candidate_consents: {
        Row: {
          candidate_id: string
          certificate_id: string
          created_at: string
          expires_at: string
          id: string
          purpose: string
          recruiter_id: string | null
          revoked_at: string | null
          scope: string
        }
        Insert: {
          candidate_id: string
          certificate_id: string
          created_at?: string
          expires_at?: string
          id?: string
          purpose?: string
          recruiter_id?: string | null
          revoked_at?: string | null
          scope: string
        }
        Update: {
          candidate_id?: string
          certificate_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          purpose?: string
          recruiter_id?: string | null
          revoked_at?: string | null
          scope?: string
        }
        Relationships: []
      }
      role_requests: {
        Row: {
          created_at: string
          id: string
          justification: string
          official_email: string | null
          organization_name: string
          requested_role: Database["public"]["Enums"]["app_role"]
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          justification: string
          official_email?: string | null
          organization_name: string
          requested_role: Database["public"]["Enums"]["app_role"]
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          justification?: string
          official_email?: string | null
          organization_name?: string
          requested_role?: Database["public"]["Enums"]["app_role"]
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      verification_shares: {
        Row: {
          candidate_id: string
          certificate_id: string
          created_at: string
          expires_at: string
          id: string
          last_accessed_at: string | null
          max_views: number | null
          revoked_at: string | null
          token_hash: string
          token_prefix: string
          view_count: number
        }
        Insert: {
          candidate_id: string
          certificate_id: string
          created_at?: string
          expires_at?: string
          id?: string
          last_accessed_at?: string | null
          max_views?: number | null
          revoked_at?: string | null
          token_hash: string
          token_prefix: string
          view_count?: number
        }
        Update: {
          candidate_id?: string
          certificate_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          last_accessed_at?: string | null
          max_views?: number | null
          revoked_at?: string | null
          token_hash?: string
          token_prefix?: string
          view_count?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          count: number
          key: string
          updated_at: string | null
          window_start: number
        }
        Insert: {
          count?: number
          key: string
          updated_at?: string | null
          window_start: number
        }
        Update: {
          count?: number
          key?: string
          updated_at?: string | null
          window_start?: number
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
      verification_logs: {
        Row: {
          certificate_id: string
          created_at: string
          id: string
          recruiter_id: string
          status: string
          trust_score: number
        }
        Insert: {
          certificate_id: string
          created_at?: string
          id?: string
          recruiter_id: string
          status: string
          trust_score?: number
        }
        Update: {
          certificate_id?: string
          created_at?: string
          id?: string
          recruiter_id?: string
          status?: string
          trust_score?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "candidate" | "recruiter" | "institution" | "admin"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["candidate", "recruiter", "institution", "admin"],
    },
  },
} as const
