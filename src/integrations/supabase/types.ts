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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
          id: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
          id?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      communities: {
        Row: {
          category: string | null
          city: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          id: string
          lat: number | null
          lng: number | null
          member_count: number
          name: string
          owner_id: string
          slug: string | null
          updated_at: string
          visibility: Database["public"]["Enums"]["community_visibility"]
        }
        Insert: {
          category?: string | null
          city?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          member_count?: number
          name: string
          owner_id: string
          slug?: string | null
          updated_at?: string
          visibility?: Database["public"]["Enums"]["community_visibility"]
        }
        Update: {
          category?: string | null
          city?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          member_count?: number
          name?: string
          owner_id?: string
          slug?: string | null
          updated_at?: string
          visibility?: Database["public"]["Enums"]["community_visibility"]
        }
        Relationships: []
      }
      community_members: {
        Row: {
          community_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          community_id: string
          created_at?: string
          id?: string
          role?: string
          user_id: string
        }
        Update: {
          community_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_members_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      connection_requests: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          kind: Database["public"]["Enums"]["request_kind"]
          live_status_id: string | null
          message: string | null
          recipient_id: string
          responded_at: string | null
          sender_id: string
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["request_kind"]
          live_status_id?: string | null
          message?: string | null
          recipient_id: string
          responded_at?: string | null
          sender_id: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["request_kind"]
          live_status_id?: string | null
          message?: string | null
          recipient_id?: string
          responded_at?: string | null
          sender_id?: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "connection_requests_live_status_id_fkey"
            columns: ["live_status_id"]
            isOneToOne: false
            referencedRelation: "live_statuses"
            referencedColumns: ["id"]
          },
        ]
      }
      connections: {
        Row: {
          created_at: string
          id: string
          is_permanent: boolean
          last_message_at: string | null
          meeting_at: string | null
          meeting_label: string | null
          meeting_lat: number | null
          meeting_lng: number | null
          meeting_proposed_by: string | null
          meeting_responded_at: string | null
          meeting_shared_by: string | null
          meeting_status: Database["public"]["Enums"]["meeting_status"]
          meetings_completed: number
          updated_at: string
          user_a: string
          user_b: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_permanent?: boolean
          last_message_at?: string | null
          meeting_at?: string | null
          meeting_label?: string | null
          meeting_lat?: number | null
          meeting_lng?: number | null
          meeting_proposed_by?: string | null
          meeting_responded_at?: string | null
          meeting_shared_by?: string | null
          meeting_status?: Database["public"]["Enums"]["meeting_status"]
          meetings_completed?: number
          updated_at?: string
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          id?: string
          is_permanent?: boolean
          last_message_at?: string | null
          meeting_at?: string | null
          meeting_label?: string | null
          meeting_lat?: number | null
          meeting_lng?: number | null
          meeting_proposed_by?: string | null
          meeting_responded_at?: string | null
          meeting_shared_by?: string | null
          meeting_status?: Database["public"]["Enums"]["meeting_status"]
          meetings_completed?: number
          updated_at?: string
          user_a?: string
          user_b?: string
        }
        Relationships: []
      }
      live_statuses: {
        Row: {
          approx_lat: number | null
          approx_lng: number | null
          category: string | null
          community_id: string | null
          created_at: string
          expires_at: string
          id: string
          intention: string
          lat: number | null
          lng: number | null
          place_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          approx_lat?: number | null
          approx_lng?: number | null
          category?: string | null
          community_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          intention: string
          lat?: number | null
          lng?: number | null
          place_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approx_lat?: number | null
          approx_lng?: number | null
          category?: string | null
          community_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          intention?: string
          lat?: number | null
          lng?: number | null
          place_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_statuses_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_statuses_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          connection_id: string
          created_at: string
          id: string
          read_at: string | null
          sender_id: string
        }
        Insert: {
          body: string
          connection_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          connection_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
        ]
      }
      places: {
        Row: {
          address: string | null
          category: string | null
          city: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          id: string
          is_verified: boolean
          lat: number | null
          lng: number | null
          name: string
          owner_id: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          category?: string | null
          city?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_verified?: boolean
          lat?: number | null
          lng?: number | null
          name: string
          owner_id?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          category?: string | null
          city?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_verified?: boolean
          lat?: number | null
          lng?: number | null
          name?: string
          owner_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"]
          avatar_url: string | null
          bio: string | null
          city: string | null
          created_at: string
          display_name: string | null
          hide_from_map: boolean
          id: string
          interests: string[]
          last_lat: number | null
          last_lng: number | null
          onboarding_completed: boolean
          updated_at: string
          username: string | null
        }
        Insert: {
          account_type?: Database["public"]["Enums"]["account_type"]
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          created_at?: string
          display_name?: string | null
          hide_from_map?: boolean
          id: string
          interests?: string[]
          last_lat?: number | null
          last_lng?: number | null
          onboarding_completed?: boolean
          updated_at?: string
          username?: string | null
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"]
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          created_at?: string
          display_name?: string | null
          hide_from_map?: boolean
          id?: string
          interests?: string[]
          last_lat?: number | null
          last_lng?: number | null
          onboarding_completed?: boolean
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          reason: string
          reported_id: string
          reporter_id: string
        }
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reported_id: string
          reporter_id: string
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reported_id?: string
          reporter_id?: string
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      complete_past_meetings: { Args: never; Returns: undefined }
      expire_connection_requests: { Args: never; Returns: undefined }
      make_connection_permanent: {
        Args: { _connection_id: string }
        Returns: {
          created_at: string
          id: string
          is_permanent: boolean
          last_message_at: string | null
          meeting_at: string | null
          meeting_label: string | null
          meeting_lat: number | null
          meeting_lng: number | null
          meeting_proposed_by: string | null
          meeting_responded_at: string | null
          meeting_shared_by: string | null
          meeting_status: Database["public"]["Enums"]["meeting_status"]
          meetings_completed: number
          updated_at: string
          user_a: string
          user_b: string
        }
        SetofOptions: {
          from: "*"
          to: "connections"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      propose_meeting: {
        Args: {
          _at?: string
          _connection_id: string
          _label: string
          _lat?: number
          _lng?: number
        }
        Returns: {
          created_at: string
          id: string
          is_permanent: boolean
          last_message_at: string | null
          meeting_at: string | null
          meeting_label: string | null
          meeting_lat: number | null
          meeting_lng: number | null
          meeting_proposed_by: string | null
          meeting_responded_at: string | null
          meeting_shared_by: string | null
          meeting_status: Database["public"]["Enums"]["meeting_status"]
          meetings_completed: number
          updated_at: string
          user_a: string
          user_b: string
        }
        SetofOptions: {
          from: "*"
          to: "connections"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      respond_connection_request: {
        Args: {
          _id: string
          _status: Database["public"]["Enums"]["request_status"]
        }
        Returns: {
          created_at: string
          expires_at: string
          id: string
          kind: Database["public"]["Enums"]["request_kind"]
          live_status_id: string | null
          message: string | null
          recipient_id: string
          responded_at: string | null
          sender_id: string
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "connection_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      respond_meeting: {
        Args: {
          _connection_id: string
          _status: Database["public"]["Enums"]["meeting_status"]
        }
        Returns: {
          created_at: string
          id: string
          is_permanent: boolean
          last_message_at: string | null
          meeting_at: string | null
          meeting_label: string | null
          meeting_lat: number | null
          meeting_lng: number | null
          meeting_proposed_by: string | null
          meeting_responded_at: string | null
          meeting_shared_by: string | null
          meeting_status: Database["public"]["Enums"]["meeting_status"]
          meetings_completed: number
          updated_at: string
          user_a: string
          user_b: string
        }
        SetofOptions: {
          from: "*"
          to: "connections"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_connection_request: {
        Args: {
          _kind?: Database["public"]["Enums"]["request_kind"]
          _live_status_id?: string
          _message?: string
          _recipient: string
        }
        Returns: {
          created_at: string
          expires_at: string
          id: string
          kind: Database["public"]["Enums"]["request_kind"]
          live_status_id: string | null
          message: string | null
          recipient_id: string
          responded_at: string | null
          sender_id: string
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "connection_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      account_type: "user" | "business"
      app_role: "user" | "business" | "admin"
      community_visibility: "public" | "private"
      meeting_status:
        | "none"
        | "proposed"
        | "accepted"
        | "declined"
        | "completed"
      request_kind: "hi" | "join"
      request_status:
        | "pending"
        | "accepted"
        | "declined"
        | "cancelled"
        | "expired"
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
      account_type: ["user", "business"],
      app_role: ["user", "business", "admin"],
      community_visibility: ["public", "private"],
      meeting_status: ["none", "proposed", "accepted", "declined", "completed"],
      request_kind: ["hi", "join"],
      request_status: [
        "pending",
        "accepted",
        "declined",
        "cancelled",
        "expired",
      ],
    },
  },
} as const
