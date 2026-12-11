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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      content_items: {
        Row: {
          assignee_id: string | null
          created_at: string
          created_by_id: string
          format: string
          hook: string | null
          id: string
          pillar: string
          priority: string
          rush_link: string | null
          script_notes: string | null
          status: string
          target_platforms: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          created_at?: string
          created_by_id: string
          format?: string
          hook?: string | null
          id?: string
          pillar?: string
          priority?: string
          rush_link?: string | null
          script_notes?: string | null
          status?: string
          target_platforms?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          created_at?: string
          created_by_id?: string
          format?: string
          hook?: string | null
          id?: string
          pillar?: string
          priority?: string
          rush_link?: string | null
          script_notes?: string | null
          status?: string
          target_platforms?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_items_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_items_created_by_id_fkey"
            columns: ["created_by_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gear_items: {
        Row: {
          category: string
          created_at: string
          id: string
          name: string
          notes: string | null
          paid_by_user_id: string | null
          payer_share_percent: number
          price_cents: number
          purchase_url: string | null
          purchased_at: string | null
          share_mode: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          paid_by_user_id?: string | null
          payer_share_percent?: number
          price_cents?: number
          purchase_url?: string | null
          purchased_at?: string | null
          share_mode?: string
          status?: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          paid_by_user_id?: string | null
          payer_share_percent?: number
          price_cents?: number
          purchase_url?: string | null
          purchased_at?: string | null
          share_mode?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gear_items_paid_by_user_id_fkey"
            columns: ["paid_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          completed_at: string | null
          created_at: string
          current_value: number
          deadline: string | null
          id: string
          metric_type: string
          platform: string
          status: string
          target_value: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          current_value?: number
          deadline?: string | null
          id?: string
          metric_type?: string
          platform?: string
          status?: string
          target_value: number
          title: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          current_value?: number
          deadline?: string | null
          id?: string
          metric_type?: string
          platform?: string
          status?: string
          target_value?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      metric_snapshots: {
        Row: {
          created_at: string
          created_by_id: string
          followers_count: number
          id: string
          monthly_views: number | null
          notes: string | null
          platform: string
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_id: string
          followers_count: number
          id?: string
          monthly_views?: number | null
          notes?: string | null
          platform: string
          recorded_at: string
        }
        Update: {
          created_at?: string
          created_by_id?: string
          followers_count?: number
          id?: string
          monthly_views?: number | null
          notes?: string | null
          platform?: string
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "metric_snapshots_created_by_id_fkey"
            columns: ["created_by_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_color: string
          created_at: string
          email: string
          id: string
          name: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_color?: string
          created_at?: string
          email: string
          id: string
          name: string
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_color?: string
          created_at?: string
          email?: string
          id?: string
          name?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      publication_slots: {
        Row: {
          caption: string | null
          content_item_id: string
          created_at: string
          id: string
          platform: string
          published_at: string | null
          published_url: string | null
          scheduled_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          content_item_id: string
          created_at?: string
          id?: string
          platform: string
          published_at?: string | null
          published_url?: string | null
          scheduled_at: string
          status?: string
          updated_at?: string
        }
        Update: {
          caption?: string | null
          content_item_id?: string
          created_at?: string
          id?: string
          platform?: string
          published_at?: string | null
          published_url?: string | null
          scheduled_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "publication_slots_content_item_id_fkey"
            columns: ["content_item_id"]
            isOneToOne: false
            referencedRelation: "content_items"
            referencedColumns: ["id"]
          },
        ]
      }
      shoot_gear_checks: {
        Row: {
          created_at: string
          gear_item_id: string | null
          id: string
          is_checked: boolean
          label: string
          shoot_session_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gear_item_id?: string | null
          id?: string
          is_checked?: boolean
          label: string
          shoot_session_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          gear_item_id?: string | null
          id?: string
          is_checked?: boolean
          label?: string
          shoot_session_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shoot_gear_checks_gear_item_id_fkey"
            columns: ["gear_item_id"]
            isOneToOne: false
            referencedRelation: "gear_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shoot_gear_checks_gear_item_id_fkey"
            columns: ["gear_item_id"]
            isOneToOne: false
            referencedRelation: "gear_items_sorted"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shoot_gear_checks_shoot_session_id_fkey"
            columns: ["shoot_session_id"]
            isOneToOne: false
            referencedRelation: "shoot_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      shoot_sessions: {
        Row: {
          created_at: string
          created_by_id: string
          id: string
          location: string | null
          scheduled_at: string
          status: string
          title: string
          updated_at: string
          weather_notes: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_id: string
          id?: string
          location?: string | null
          scheduled_at: string
          status?: string
          title: string
          updated_at?: string
          weather_notes?: string | null
        }
        Update: {
          created_at?: string
          created_by_id?: string
          id?: string
          location?: string | null
          scheduled_at?: string
          status?: string
          title?: string
          updated_at?: string
          weather_notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shoot_sessions_created_by_id_fkey"
            columns: ["created_by_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shot_items: {
        Row: {
          content_item_id: string | null
          created_at: string
          description: string
          duration_seconds: number | null
          id: string
          shoot_session_id: string
          shot_type: string
          sort_order: number
          status: string
          storage_ref: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content_item_id?: string | null
          created_at?: string
          description: string
          duration_seconds?: number | null
          id?: string
          shoot_session_id: string
          shot_type?: string
          sort_order?: number
          status?: string
          storage_ref?: string | null
          updated_at?: string
        }
        Update: {
          content_item_id?: string | null
          created_at?: string
          description?: string
          duration_seconds?: number | null
          id?: string
          shoot_session_id?: string
          shot_type?: string
          sort_order?: number
          status?: string
          storage_ref?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shot_items_content_item_id_fkey"
            columns: ["content_item_id"]
            isOneToOne: false
            referencedRelation: "content_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shot_items_shoot_session_id_fkey"
            columns: ["shoot_session_id"]
            isOneToOne: false
            referencedRelation: "shoot_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      social_network_settings: {
        Row: {
          color_hex: string
          enabled: boolean
          platform: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color_hex: string
          enabled?: boolean
          platform: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color_hex?: string
          enabled?: boolean
          platform?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      gear_items_sorted: {
        Row: {
          category: string | null
          created_at: string | null
          id: string | null
          name: string | null
          notes: string | null
          paid_by_user_id: string | null
          payer_share_percent: number | null
          price_cents: number | null
          purchase_url: string | null
          purchased_at: string | null
          share_mode: string | null
          status: string | null
          status_rank: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string | null
          id?: string | null
          name?: string | null
          notes?: string | null
          paid_by_user_id?: string | null
          payer_share_percent?: number | null
          price_cents?: number | null
          purchase_url?: string | null
          purchased_at?: string | null
          share_mode?: string | null
          status?: string | null
          status_rank?: never
          updated_at?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string | null
          id?: string | null
          name?: string | null
          notes?: string | null
          paid_by_user_id?: string | null
          payer_share_percent?: number | null
          price_cents?: number | null
          purchase_url?: string | null
          purchased_at?: string | null
          share_mode?: string | null
          status?: string | null
          status_rank?: never
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gear_items_paid_by_user_id_fkey"
            columns: ["paid_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals_sorted: {
        Row: {
          active_rank: number | null
          completed_at: string | null
          created_at: string | null
          current_value: number | null
          deadline: string | null
          id: string | null
          metric_type: string | null
          platform: string | null
          status: string | null
          target_value: number | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active_rank?: never
          completed_at?: string | null
          created_at?: string | null
          current_value?: number | null
          deadline?: string | null
          id?: string | null
          metric_type?: string | null
          platform?: string | null
          status?: string | null
          target_value?: number | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          active_rank?: never
          completed_at?: string | null
          created_at?: string | null
          current_value?: number | null
          deadline?: string | null
          id?: string | null
          metric_type?: string | null
          platform?: string | null
          status?: string | null
          target_value?: number | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      create_shoot_gear_check: {
        Args: { p_check: Json }
        Returns: {
          created_at: string
          gear_item_id: string | null
          id: string
          is_checked: boolean
          label: string
          shoot_session_id: string
          sort_order: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "shoot_gear_checks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_shoot_session_with_children: {
        Args: { p_gear_checks?: Json; p_session: Json; p_shots?: Json }
        Returns: string
      }
      create_shot_item: {
        Args: { p_shot: Json }
        Returns: {
          content_item_id: string | null
          created_at: string
          description: string
          duration_seconds: number | null
          id: string
          shoot_session_id: string
          shot_type: string
          sort_order: number
          status: string
          storage_ref: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "shot_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ping: { Args: Record<PropertyKey, never>; Returns: boolean }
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
