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
    PostgrestVersion: "14.15"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      documents: {
        Row: {
          archived_at: string | null
          body: string
          created_at: string
          format: string
          id: string
          initiative_id: string
          title: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          body?: string
          created_at?: string
          format?: string
          id?: string
          initiative_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          body?: string
          created_at?: string
          format?: string
          id?: string
          initiative_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_initiative_id_fkey"
            columns: ["initiative_id"]
            isOneToOne: false
            referencedRelation: "initiatives"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_requests: {
        Row: {
          author_id: string
          created_at: string
          description: string
          id: string
          page_path: string | null
          resolution: string | null
          resolved_at: string | null
          title: string
          use_case: string | null
        }
        Insert: {
          author_id: string
          created_at?: string
          description: string
          id?: string
          page_path?: string | null
          resolution?: string | null
          resolved_at?: string | null
          title: string
          use_case?: string | null
        }
        Update: {
          author_id?: string
          created_at?: string
          description?: string
          id?: string
          page_path?: string | null
          resolution?: string | null
          resolved_at?: string | null
          title?: string
          use_case?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feature_requests_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_request_runs: {
        Row: {
          attempt: number
          branch: string | null
          created_at: string
          cursor_agent_id: string | null
          cursor_run_id: string | null
          error: string | null
          feature_request_id: string
          finished_at: string | null
          id: string
          launched_by: string | null
          model: string | null
          pr_url: string | null
          qa_notes: string | null
          status: string
          summary: string | null
          updated_at: string
        }
        Insert: {
          attempt?: number
          branch?: string | null
          created_at?: string
          cursor_agent_id?: string | null
          cursor_run_id?: string | null
          error?: string | null
          feature_request_id: string
          finished_at?: string | null
          id?: string
          launched_by?: string | null
          model?: string | null
          pr_url?: string | null
          qa_notes?: string | null
          status?: string
          summary?: string | null
          updated_at?: string
        }
        Update: {
          attempt?: number
          branch?: string | null
          created_at?: string
          cursor_agent_id?: string | null
          cursor_run_id?: string | null
          error?: string | null
          feature_request_id?: string
          finished_at?: string | null
          id?: string
          launched_by?: string | null
          model?: string | null
          pr_url?: string | null
          qa_notes?: string | null
          status?: string
          summary?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_request_runs_feature_request_id_fkey"
            columns: ["feature_request_id"]
            isOneToOne: false
            referencedRelation: "feature_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_request_runs_launched_by_fkey"
            columns: ["launched_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_request_votes: {
        Row: {
          created_at: string
          feature_request_id: string
          vote: number
          voter_id: string
        }
        Insert: {
          created_at?: string
          feature_request_id: string
          vote: number
          voter_id: string
        }
        Update: {
          created_at?: string
          feature_request_id?: string
          vote?: number
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_request_votes_feature_request_id_fkey"
            columns: ["feature_request_id"]
            isOneToOne: false
            referencedRelation: "feature_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_request_votes_voter_id_fkey"
            columns: ["voter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      initiatives: {
        Row: {
          archived_at: string | null
          color: string
          due_confirmed_at: string | null
          due_date: string | null
          id: string
          name: string
          owner_id: string | null
          position: number
          start_date: string | null
        }
        Insert: {
          archived_at?: string | null
          color?: string
          due_confirmed_at?: string | null
          due_date?: string | null
          id?: string
          name: string
          owner_id?: string | null
          position?: number
          start_date?: string | null
        }
        Update: {
          archived_at?: string | null
          color?: string
          due_confirmed_at?: string | null
          due_date?: string | null
          id?: string
          name?: string
          owner_id?: string | null
          position?: number
          start_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "initiatives_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      initiative_phases: {
        Row: {
          created_at: string
          id: string
          initiative_id: string
          name: string
          position: number
        }
        Insert: {
          created_at?: string
          id?: string
          initiative_id: string
          name: string
          position?: number
        }
        Update: {
          created_at?: string
          id?: string
          initiative_id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "initiative_phases_initiative_id_fkey"
            columns: ["initiative_id"]
            isOneToOne: false
            referencedRelation: "initiatives"
            referencedColumns: ["id"]
          },
        ]
      }
      procedures: {
        Row: {
          created_at: string
          document_id: string | null
          id: string
          last_reviewed_at: string | null
          name: string
          owner_id: string | null
          position: number
          purpose: string
          updated_at: string
          work_area: string
        }
        Insert: {
          created_at?: string
          document_id?: string | null
          id?: string
          last_reviewed_at?: string | null
          name: string
          owner_id?: string | null
          position?: number
          purpose?: string
          updated_at?: string
          work_area: string
        }
        Update: {
          created_at?: string
          document_id?: string | null
          id?: string
          last_reviewed_at?: string | null
          name?: string
          owner_id?: string | null
          position?: number
          purpose?: string
          updated_at?: string
          work_area?: string
        }
        Relationships: [
          {
            foreignKeyName: "procedures_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procedures_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          can_ship: boolean
          created_at: string
          default_work_area: string | null
          email: string
          id: string
          is_admin: boolean
          name: string
          role_description: string
          role_label: string
        }
        Insert: {
          can_ship?: boolean
          created_at?: string
          default_work_area?: string | null
          email: string
          id: string
          is_admin?: boolean
          name?: string
          role_description?: string
          role_label?: string
        }
        Update: {
          can_ship?: boolean
          created_at?: string
          default_work_area?: string | null
          email?: string
          id?: string
          is_admin?: boolean
          name?: string
          role_description?: string
          role_label?: string
        }
        Relationships: []
      }
      handoffs: {
        Row: {
          apply_owner: boolean
          apply_work_area: boolean
          completed_at: string | null
          context: string
          created_at: string
          due_at: string | null
          from_profile_id: string
          from_region: string
          from_work_area: string
          id: string
          issue_category: string | null
          links: string
          open_questions: string
          procedure_id: string | null
          requested_action: string
          responded_at: string | null
          response_note: string
          route_id: string | null
          route_reason: string
          state: string
          task_id: string
          to_profile_id: string | null
          to_region: string
          to_work_area: string
          updated_at: string
        }
        Insert: {
          apply_owner?: boolean
          apply_work_area?: boolean
          completed_at?: string | null
          context?: string
          created_at?: string
          due_at?: string | null
          from_profile_id: string
          from_region?: string
          from_work_area: string
          id?: string
          issue_category?: string | null
          links?: string
          open_questions?: string
          procedure_id?: string | null
          requested_action?: string
          responded_at?: string | null
          response_note?: string
          route_id?: string | null
          route_reason?: string
          state?: string
          task_id: string
          to_profile_id?: string | null
          to_region?: string
          to_work_area: string
          updated_at?: string
        }
        Update: {
          apply_owner?: boolean
          apply_work_area?: boolean
          completed_at?: string | null
          context?: string
          created_at?: string
          due_at?: string | null
          from_profile_id?: string
          from_region?: string
          from_work_area?: string
          id?: string
          issue_category?: string | null
          links?: string
          open_questions?: string
          procedure_id?: string | null
          requested_action?: string
          responded_at?: string | null
          response_note?: string
          route_id?: string | null
          route_reason?: string
          state?: string
          task_id?: string
          to_profile_id?: string | null
          to_region?: string
          to_work_area?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "handoffs_from_profile_id_fkey"
            columns: ["from_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoffs_procedure_id_fkey"
            columns: ["procedure_id"]
            isOneToOne: false
            referencedRelation: "procedures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoffs_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "work_area_routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoffs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoffs_to_profile_id_fkey"
            columns: ["to_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      work_area_routes: {
        Row: {
          active: boolean
          backup_owner_id: string | null
          created_at: string
          id: string
          issue_category: string
          notes: string
          position: number
          primary_owner_id: string | null
          role_label: string
          updated_at: string
          work_area: string
        }
        Insert: {
          active?: boolean
          backup_owner_id?: string | null
          created_at?: string
          id?: string
          issue_category: string
          notes?: string
          position?: number
          primary_owner_id?: string | null
          role_label: string
          updated_at?: string
          work_area?: string
        }
        Update: {
          active?: boolean
          backup_owner_id?: string | null
          created_at?: string
          id?: string
          issue_category?: string
          notes?: string
          position?: number
          primary_owner_id?: string | null
          role_label?: string
          updated_at?: string
          work_area?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_area_routes_backup_owner_id_fkey"
            columns: ["backup_owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_area_routes_primary_owner_id_fkey"
            columns: ["primary_owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      task_documents: {
        Row: {
          document_id: string
          linked_at: string
          task_id: string
        }
        Insert: {
          document_id: string
          linked_at?: string
          task_id: string
        }
        Update: {
          document_id?: string
          linked_at?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_documents_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_documents_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          task_id: string
          updated_at: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          task_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_notes_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          archived_at: string | null
          assigned_by: string | null
          component_failure: string | null
          created_at: string
          created_by: string | null
          due_confirmed_at: string | null
          due_date: string | null
          id: string
          initiative_id: string
          issue_category: string | null
          location: string | null
          model_type: string | null
          notes: string
          owner_id: string | null
          parent_task_id: string | null
          phase_id: string | null
          queue_position: number | null
          routine_document_id: string | null
          routine_name: string | null
          status: string
          title: string
          unit_id: string | null
          updated_at: string
          urgent: boolean
          urgent_at: string | null
          urgent_reason: string | null
          work_area: string
        }
        Insert: {
          archived_at?: string | null
          assigned_by?: string | null
          component_failure?: string | null
          created_at?: string
          created_by?: string | null
          due_confirmed_at?: string | null
          due_date?: string | null
          id?: string
          initiative_id: string
          issue_category?: string | null
          location?: string | null
          model_type?: string | null
          notes?: string
          owner_id?: string | null
          parent_task_id?: string | null
          phase_id?: string | null
          queue_position?: number | null
          routine_document_id?: string | null
          routine_name?: string | null
          status?: string
          title: string
          unit_id?: string | null
          updated_at?: string
          urgent?: boolean
          urgent_at?: string | null
          urgent_reason?: string | null
          work_area?: string | null
        }
        Update: {
          archived_at?: string | null
          assigned_by?: string | null
          component_failure?: string | null
          created_at?: string
          created_by?: string | null
          due_confirmed_at?: string | null
          due_date?: string | null
          id?: string
          initiative_id?: string
          issue_category?: string | null
          location?: string | null
          model_type?: string | null
          notes?: string
          owner_id?: string | null
          parent_task_id?: string | null
          phase_id?: string | null
          queue_position?: number | null
          routine_document_id?: string | null
          routine_name?: string | null
          status?: string
          title?: string
          unit_id?: string | null
          updated_at?: string
          urgent?: boolean
          urgent_at?: string | null
          urgent_reason?: string | null
          work_area?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_routine_document_id_fkey"
            columns: ["routine_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_initiative_id_fkey"
            columns: ["initiative_id"]
            isOneToOne: false
            referencedRelation: "initiatives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_parent_task_id_fkey"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_phase_id_fkey"
            columns: ["phase_id"]
            isOneToOne: false
            referencedRelation: "initiative_phases"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_ship: { Args: never; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      is_visionary: { Args: never; Returns: boolean }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
