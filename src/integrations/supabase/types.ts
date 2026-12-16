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
        ComputedFields: never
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
      booking_requests: {
        Row: {
          court_id: string | null
          court_name: string | null
          created_at: string | null
          id: string
          note: string | null
          requested_date: string | null
          requested_time: string
          status: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          court_id?: string | null
          court_name?: string | null
          created_at?: string | null
          id?: string
          note?: string | null
          requested_date?: string | null
          requested_time: string
          status?: string | null
          user_id?: string | null
        }
        Update: {
          court_id?: string | null
          court_name?: string | null
          created_at?: string | null
          id?: string
          note?: string | null
          requested_date?: string | null
          requested_time?: string
          status?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_requests_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      communities: {
        Row: {
          category: string | null
          city: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          discoverability: Database["public"]["Enums"]["community_discoverability"]
          event_publish_policy: Database["public"]["Enums"]["community_event_policy"]
          id: string
          join_policy: Database["public"]["Enums"]["community_join_policy"]
          lat: number | null
          lng: number | null
          member_count: number
          name: string
          owner_id: string
          slug: string | null
          updated_at: string
          visibility: Database["public"]["Enums"]["community_visibility"]
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          city?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          discoverability?: Database["public"]["Enums"]["community_discoverability"]
          event_publish_policy?: Database["public"]["Enums"]["community_event_policy"]
          id?: string
          join_policy?: Database["public"]["Enums"]["community_join_policy"]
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
          discoverability?: Database["public"]["Enums"]["community_discoverability"]
          event_publish_policy?: Database["public"]["Enums"]["community_event_policy"]
          id?: string
          join_policy?: Database["public"]["Enums"]["community_join_policy"]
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
      community_announcements: {
        Row: {
          audience: string
          author_id: string
          body: string | null
          community_id: string
          created_at: string
          event_id: string | null
          helper_id: string | null
          id: string
          needs_help: boolean
          resolved_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          author_id: string
          body?: string | null
          community_id: string
          created_at?: string
          event_id?: string | null
          helper_id?: string | null
          id?: string
          needs_help?: boolean
          resolved_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          audience?: string
          author_id?: string
          body?: string | null
          community_id?: string
          created_at?: string
          event_id?: string | null
          helper_id?: string | null
          id?: string
          needs_help?: boolean
          resolved_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_announcements_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_announcements_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_announcements_helper_id_fkey"
            columns: ["helper_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      community_invites: {
        Row: {
          community_id: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          revoked_at: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          revoked_at?: string | null
          token: string
          updated_at?: string
        }
        Update: {
          community_id?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          revoked_at?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_invites_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_members: {
        Row: {
          can_publish_events: boolean
          community_id: string
          created_at: string
          id: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_publish_events?: boolean
          community_id: string
          created_at?: string
          id?: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          can_publish_events?: boolean
          community_id?: string
          created_at?: string
          id?: string
          role?: string
          status?: string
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
      community_notification_prefs: {
        Row: {
          announcements: boolean
          community_id: string
          created_at: string
          event_reminders: boolean
          id: string
          important: boolean
          member_live: boolean
          new_events: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcements?: boolean
          community_id: string
          created_at?: string
          event_reminders?: boolean
          id?: string
          important?: boolean
          member_live?: boolean
          new_events?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          announcements?: boolean
          community_id?: string
          created_at?: string
          event_reminders?: boolean
          id?: string
          important?: boolean
          member_live?: boolean
          new_events?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_notification_prefs_community_id_fkey"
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
          is_demo: boolean
          kind: Database["public"]["Enums"]["request_kind"]
          live_status_id: string | null
          message: string | null
          recipient_id: string
          responded_at: string | null
          sender_id: string
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          is_demo?: boolean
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
          is_demo?: boolean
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
          is_demo: boolean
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
          proposal_at: string | null
          proposal_by: string | null
          proposal_label: string | null
          proposal_lat: number | null
          proposal_lng: number | null
          updated_at: string
          user_a: string
          user_b: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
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
          proposal_at?: string | null
          proposal_by?: string | null
          proposal_label?: string | null
          proposal_lat?: number | null
          proposal_lng?: number | null
          updated_at?: string
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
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
          proposal_at?: string | null
          proposal_by?: string | null
          proposal_label?: string | null
          proposal_lat?: number | null
          proposal_lng?: number | null
          updated_at?: string
          user_a?: string
          user_b?: string
        }
        Relationships: []
      }
      courts: {
        Row: {
          address: string | null
          city: string | null
          created_at: string
          district: string | null
          id: string
          indoor: boolean | null
          lat: number | null
          lng: number | null
          name: string
          notes: string | null
          outdoor: boolean | null
          phone: string | null
          sport: string | null
          status: string | null
          surface: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          created_at?: string
          district?: string | null
          id?: string
          indoor?: boolean | null
          lat?: number | null
          lng?: number | null
          name: string
          notes?: string | null
          outdoor?: boolean | null
          phone?: string | null
          sport?: string | null
          status?: string | null
          surface?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          created_at?: string
          district?: string | null
          id?: string
          indoor?: boolean | null
          lat?: number | null
          lng?: number | null
          name?: string
          notes?: string | null
          outdoor?: boolean | null
          phone?: string | null
          sport?: string | null
          status?: string | null
          surface?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      demo_events: {
        Row: {
          action: string
          actor: string
          actor_id: string | null
          created_at: string
          id: string
          next_state: string | null
          owner_id: string
          prev_state: string | null
          record: string | null
          target_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          actor_id?: string | null
          created_at?: string
          id?: string
          next_state?: string | null
          owner_id: string
          prev_state?: string | null
          record?: string | null
          target_id?: string | null
        }
        Update: {
          action?: string
          actor?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          next_state?: string | null
          owner_id?: string
          prev_state?: string | null
          record?: string | null
          target_id?: string | null
        }
        Relationships: []
      }
      demo_personas: {
        Row: {
          activity: string
          activity_label: string
          avatar_url: string
          behavior: string
          bio: string
          created_at: string
          display_name: string
          duration_min: number
          id: string
          intention: string
          interests: string[]
          lat: number
          lng: number
          reply: string
          scenario: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          activity: string
          activity_label: string
          avatar_url: string
          behavior: string
          bio: string
          created_at?: string
          display_name: string
          duration_min: number
          id: string
          intention: string
          interests?: string[]
          lat: number
          lng: number
          reply: string
          scenario: string
          sort: number
        }
        Update: {
          activity?: string
          activity_label?: string
          avatar_url?: string
          behavior?: string
          bio?: string
          created_at?: string
          display_name?: string
          duration_min?: number
          id?: string
          intention?: string
          interests?: string[]
          lat?: number
          lng?: number
          reply?: string
          scenario?: string
          sort?: number
        }
        Relationships: []
      }
      demo_sim: {
        Row: {
          city_mode: string
          created_at: string
          enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city_mode?: string
          created_at?: string
          enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          city_mode?: string
          created_at?: string
          enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      event_participants: {
        Row: {
          created_at: string
          event_id: string
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_payment_reports: {
        Row: {
          amount_cents: number
          confirmed_at: string | null
          confirmed_by: string | null
          currency: string
          event_id: string
          instructions: string
          method: string
          payment_url: string | null
          recipient: string
          reported_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          currency: string
          event_id: string
          instructions: string
          method: string
          payment_url?: string | null
          recipient: string
          reported_at?: string
          status: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          currency?: string
          event_id?: string
          instructions?: string
          method?: string
          payment_url?: string | null
          recipient?: string
          reported_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_payment_reports_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_payment_reports_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_payment_reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_payment_terms: {
        Row: {
          amount_cents: number
          currency: string
          event_id: string
          instructions: string
          method: string
          payment_url: string | null
          recipient: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          currency?: string
          event_id: string
          instructions: string
          method: string
          payment_url?: string | null
          recipient: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          currency?: string
          event_id?: string
          instructions?: string
          method?: string
          payment_url?: string | null
          recipient?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_payment_terms_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          capacity: number | null
          city: string | null
          community_id: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          ends_at: string | null
          external_event_id: string | null
          host_id: string
          id: string
          lat: number | null
          lng: number | null
          name: string
          place: string
          review_reason: string | null
          review_status: Database["public"]["Enums"]["event_review_status"]
          reviewed_at: string | null
          reviewed_by: string | null
          show_in_city: boolean
          starts_at: string
          status: Database["public"]["Enums"]["event_status"]
          submitted_by: string | null
          updated_at: string
          visibility: Database["public"]["Enums"]["event_visibility"]
        }
        ComputedFields: never
        Insert: {
          capacity?: number | null
          city?: string | null
          community_id?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string | null
          external_event_id?: string | null
          host_id: string
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          place: string
          review_reason?: string | null
          review_status?: Database["public"]["Enums"]["event_review_status"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          show_in_city?: boolean
          starts_at: string
          status?: Database["public"]["Enums"]["event_status"]
          submitted_by?: string | null
          updated_at?: string
          visibility?: Database["public"]["Enums"]["event_visibility"]
        }
        Update: {
          capacity?: number | null
          city?: string | null
          community_id?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string | null
          external_event_id?: string | null
          host_id?: string
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          place?: string
          review_reason?: string | null
          review_status?: Database["public"]["Enums"]["event_review_status"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          show_in_city?: boolean
          starts_at?: string
          status?: Database["public"]["Enums"]["event_status"]
          submitted_by?: string | null
          updated_at?: string
          visibility?: Database["public"]["Enums"]["event_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "events_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_external_event_id_fkey"
            columns: ["external_event_id"]
            isOneToOne: false
            referencedRelation: "external_events"
            referencedColumns: ["id"]
          },
        ]
      }
      external_event_intents: {
        Row: {
          created_at: string
          external_event_id: string
          id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_event_id: string
          id?: string
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          external_event_id?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_event_intents_external_event_id_fkey"
            columns: ["external_event_id"]
            isOneToOne: false
            referencedRelation: "external_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_event_intents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      external_event_rejections: {
        Row: {
          created_at: string
          detail: string | null
          id: string
          reason: string
          run_started_at: string
          source: string
          source_event_id: string | null
          source_url: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          id?: string
          reason: string
          run_started_at: string
          source: string
          source_event_id?: string | null
          source_url?: string | null
          title?: string | null
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: string
          reason?: string
          run_started_at?: string
          source?: string
          source_event_id?: string | null
          source_url?: string | null
          title?: string | null
        }
        Relationships: []
      }
      external_events: {
        Row: {
          address: string | null
          category: string
          city: string | null
          coord_precision: string
          created_at: string
          currency: string | null
          description: string | null
          ends_at: string | null
          fingerprint: string
          first_seen_at: string
          going_count: number
          id: string
          import_confidence: number
          interested_count: number
          is_all_day: boolean
          is_free: boolean | null
          is_published: boolean
          last_seen_at: string
          lat: number | null
          lng: number | null
          price_max: number | null
          price_min: number | null
          source: string
          source_event_id: string
          source_image_url: string | null
          source_refs: NonNullable<Json>
          source_updated_at: string | null
          source_url: string
          starts_at: string
          status: string
          timezone: string
          title: string
          updated_at: string
          venue_name: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          category?: string
          city?: string | null
          coord_precision?: string
          created_at?: string
          currency?: string | null
          description?: string | null
          ends_at?: string | null
          fingerprint: string
          first_seen_at?: string
          going_count?: number
          id?: string
          import_confidence?: number
          interested_count?: number
          is_all_day?: boolean
          is_free?: boolean | null
          is_published?: boolean
          last_seen_at?: string
          lat?: number | null
          lng?: number | null
          price_max?: number | null
          price_min?: number | null
          source: string
          source_event_id: string
          source_image_url?: string | null
          source_refs?: NonNullable<Json>
          source_updated_at?: string | null
          source_url: string
          starts_at: string
          status?: string
          timezone?: string
          title: string
          updated_at?: string
          venue_name?: string | null
        }
        Update: {
          address?: string | null
          category?: string
          city?: string | null
          coord_precision?: string
          created_at?: string
          currency?: string | null
          description?: string | null
          ends_at?: string | null
          fingerprint?: string
          first_seen_at?: string
          going_count?: number
          id?: string
          import_confidence?: number
          interested_count?: number
          is_all_day?: boolean
          is_free?: boolean | null
          is_published?: boolean
          last_seen_at?: string
          lat?: number | null
          lng?: number | null
          price_max?: number | null
          price_min?: number | null
          source?: string
          source_event_id?: string
          source_image_url?: string | null
          source_refs?: NonNullable<Json>
          source_updated_at?: string | null
          source_url?: string
          starts_at?: string
          status?: string
          timezone?: string
          title?: string
          updated_at?: string
          venue_name?: string | null
        }
        Relationships: []
      }
      external_geocode_cache: {
        Row: {
          created_at: string
          id: string
          lat: number | null
          lng: number | null
          lookup_key: string
          provider: string
          query: string
          resolved_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          lookup_key: string
          provider?: string
          query: string
          resolved_label?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          lookup_key?: string
          provider?: string
          query?: string
          resolved_label?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      external_ingest_lease: {
        Row: {
          created_at: string
          expires_at: string | null
          id: boolean
          last_finished_at: string | null
          locked_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: boolean
          last_finished_at?: string | null
          locked_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: boolean
          last_finished_at?: string | null
          locked_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      external_ingestion_runs: {
        Row: {
          created_at: string
          deduped_count: number
          error_count: number
          error_summary: string | null
          fetched_count: number
          finished_at: string | null
          id: string
          inserted_count: number
          published_count: number
          skipped_count: number
          source: string
          started_at: string
          status: string
          updated_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deduped_count?: number
          error_count?: number
          error_summary?: string | null
          fetched_count?: number
          finished_at?: string | null
          id?: string
          inserted_count?: number
          published_count?: number
          skipped_count?: number
          source: string
          started_at?: string
          status?: string
          updated_count?: number
        }
        Update: {
          created_at?: string
          deduped_count?: number
          error_count?: number
          error_summary?: string | null
          fetched_count?: number
          finished_at?: string | null
          id?: string
          inserted_count?: number
          published_count?: number
          skipped_count?: number
          source?: string
          started_at?: string
          status?: string
          updated_count?: number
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
          is_active: boolean
          is_demo: boolean
          lat: number | null
          lng: number | null
          place_id: string | null
          radius_m: number
          started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approx_lat?: number | null
          approx_lng?: number | null
          category?: string | null
          community_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          intention: string
          is_active?: boolean
          is_demo?: boolean
          lat?: number | null
          lng?: number | null
          place_id?: string | null
          radius_m?: number
          started_at?: string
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
          is_active?: boolean
          is_demo?: boolean
          lat?: number | null
          lng?: number | null
          place_id?: string | null
          radius_m?: number
          started_at?: string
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
          is_demo: boolean
          read_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          connection_id: string
          created_at?: string
          id?: string
          is_demo?: boolean
          read_at?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          connection_id?: string
          created_at?: string
          id?: string
          is_demo?: boolean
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
      notifications: {
        Row: {
          actor_id: string | null
          body: string | null
          community_id: string | null
          connection_id: string | null
          created_at: string
          dedupe_key: string | null
          event_id: string | null
          id: string
          kind: Database["public"]["Enums"]["notification_kind"]
          priority: Database["public"]["Enums"]["notification_priority"]
          read_at: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body?: string | null
          community_id?: string | null
          connection_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          event_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["notification_kind"]
          priority?: Database["public"]["Enums"]["notification_priority"]
          read_at?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          body?: string | null
          community_id?: string | null
          connection_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          event_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["notification_kind"]
          priority?: Database["public"]["Enums"]["notification_priority"]
          read_at?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          created_at: string
          description: string | null
          id: string
          kind: Database["public"]["Enums"]["offer_kind"]
          owner_id: string
          place_id: string
          title: string
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["offer_kind"]
          owner_id: string
          place_id: string
          title: string
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["offer_kind"]
          owner_id?: string
          place_id?: string
          title?: string
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "offers_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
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
          is_demo: boolean
          is_verified: boolean
          lat: number | null
          lng: number | null
          name: string
          opening_hours: string | null
          owner_id: string
          phone: string | null
          photos: string[]
          review_note: string | null
          reviewed_at: string | null
          status: Database["public"]["Enums"]["place_status"]
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          category?: string | null
          city?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_demo?: boolean
          is_verified?: boolean
          lat?: number | null
          lng?: number | null
          name: string
          opening_hours?: string | null
          owner_id?: string
          phone?: string | null
          photos?: string[]
          review_note?: string | null
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["place_status"]
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          category?: string | null
          city?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_demo?: boolean
          is_verified?: boolean
          lat?: number | null
          lng?: number | null
          name?: string
          opening_hours?: string | null
          owner_id?: string
          phone?: string | null
          photos?: string[]
          review_note?: string | null
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["place_status"]
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      pro_access: {
        Row: {
          updated_at: string
          user_id: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          updated_at?: string
          user_id: string
          valid_until: string
        }
        Update: {
          updated_at?: string
          user_id?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_access_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_interest_requests: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_interest_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_offer: {
        Row: {
          amount_cents: number
          currency: string
          duration_days: number
          enabled: boolean
          id: boolean
          payment_terms: string | null
          payment_url: string
          support_contact: string | null
          tools_paywalled: boolean
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          currency?: string
          duration_days?: number
          enabled?: boolean
          id?: boolean
          payment_terms?: string | null
          payment_url?: string
          support_contact?: string | null
          tools_paywalled?: boolean
        }
        Update: {
          amount_cents?: number
          currency?: string
          duration_days?: number
          enabled?: boolean
          id?: boolean
          payment_terms?: string | null
          payment_url?: string
          support_contact?: string | null
          tools_paywalled?: boolean
        }
        Relationships: []
      }
      pro_payment_orders: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string
          duration_days: number
          granted_until: string | null
          id: string
          payment_terms: string
          payment_url: string
          reported_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          support_contact: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          currency: string
          duration_days: number
          granted_until?: string | null
          id?: string
          payment_terms: string
          payment_url: string
          reported_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          support_contact: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string
          duration_days?: number
          granted_until?: string | null
          id?: string
          payment_terms?: string
          payment_url?: string
          reported_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          support_contact?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_payment_orders_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_payment_orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sports_profiles: {
        Row: {
          id: string
          user_id: string
          role: string
          sports: string[]
          skill_level: string | null
          city: string | null
          hourly_rate: number | null
          bio: string | null
          is_available: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          role: string
          sports?: string[]
          skill_level?: string | null
          city?: string | null
          hourly_rate?: number | null
          bio?: string | null
          is_available?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          role?: string
          sports?: string[]
          skill_level?: string | null
          city?: string | null
          hourly_rate?: number | null
          bio?: string | null
          is_available?: boolean
          created_at?: string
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
          is_demo: boolean
          last_lat: number | null
          last_lng: number | null
          onboarding_completed: boolean
          referral_code: string
          referred_at: string | null
          referred_by: string | null
          updated_at: string
          username: string | null
        }
        ComputedFields: never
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
          is_demo?: boolean
          last_lat?: number | null
          last_lng?: number | null
          onboarding_completed?: boolean
          referral_code?: string
          referred_at?: string | null
          referred_by?: string | null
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
          is_demo?: boolean
          last_lat?: number | null
          last_lng?: number | null
          onboarding_completed?: boolean
          referral_code?: string
          referred_at?: string | null
          referred_by?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      push_outbox: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          id: number
          kind: Database["public"]["Enums"]["notification_kind"]
          last_error: string | null
          next_attempt_at: string
          notification_id: string
          processed_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: never
          kind: Database["public"]["Enums"]["notification_kind"]
          last_error?: string | null
          next_attempt_at?: string
          notification_id: string
          processed_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: never
          kind?: Database["public"]["Enums"]["notification_kind"]
          last_error?: string | null
          next_attempt_at?: string
          notification_id?: string
          processed_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_outbox_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: true
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          enabled: boolean
          endpoint: string
          id: string
          last_seen_at: string
          locale: string
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          enabled?: boolean
          endpoint: string
          id?: string
          last_seen_at?: string
          locale?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          enabled?: boolean
          endpoint?: string
          id?: string
          last_seen_at?: string
          locale?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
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
        ComputedFields: never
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_community_help: {
        Args: { p_announcement_id: string; p_help: boolean }
        Returns: undefined
      }
      claim_referral: { Args: { _code: string }; Returns: boolean }
      community_invite_accept: { Args: { _token: string }; Returns: Json }
      community_invite_create: { Args: { _community: string }; Returns: Json }
      community_invite_get: { Args: { _community: string }; Returns: Json }
      community_invite_peek: { Args: { _token: string }; Returns: Json }
      community_invite_revoke: {
        Args: { _community: string }
        Returns: undefined
      }
      community_public_card: { Args: { _community_id: string }; Returns: Json }
      community_public_page: { Args: { _key: string }; Returns: Json }
      community_schedule: { Args: { p_community_id: string }; Returns: Json }
      community_slugify: { Args: { _text: string }; Returns: string }
      complete_past_meetings: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      configure_event_payment: {
        Args: {
          p_amount_cents: number
          p_event_id: string
          p_instructions: string
          p_method: string
          p_payment_url: string
          p_recipient: string
        }
        Returns: undefined
      }
      create_pro_order: { Args: Record<PropertyKey, never>; Returns: string }
      create_weekly_classes: {
        Args: {
          p_days: number[]
          p_request: string
          p_revision: string
          p_source: string
          p_weeks: number
          p_zone: string
        }
        Returns: string[]
      }
      demo_action: { Args: { _action: string; _demo: string }; Returns: string }
      demo_happy_path: { Args: { _demo: string }; Returns: string }
      demo_reset: { Args: Record<PropertyKey, never>; Returns: number }
      demo_seed: { Args: Record<PropertyKey, never>; Returns: number }
      demo_set_city_mode: { Args: { _mode: string }; Returns: string }
      demo_set_enabled: { Args: { _enabled: boolean }; Returns: boolean }
      demo_state: { Args: { _demo: string; _owner: string }; Returns: string }
      demo_tick: { Args: Record<PropertyKey, never>; Returns: Json }
      discover_communities: {
        Args: { _cities?: string[]; _limit?: number }
        Returns: Json
      }
      dispatch_event_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      event_public_card: { Args: { _event_id: string }; Returns: Json }
      expire_connection_requests: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      external_ingest_acquire: {
        Args: { _ttl_seconds?: number }
        Returns: boolean
      }
      external_ingest_release: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      external_ingest_set_secret: {
        Args: { _secret: string }
        Returns: undefined
      }
      external_ingest_wake: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      generate_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_my_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      join_community: { Args: { _community: string }; Returns: string }
      leave_community: { Args: { _community: string }; Returns: undefined }
      make_connection_permanent: {
        Args: { _connection_id: string }
        Returns: {
          created_at: string
          id: string
          is_demo: boolean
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
          proposal_at: string | null
          proposal_by: string | null
          proposal_label: string | null
          proposal_lat: number | null
          proposal_lng: number | null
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
      preview_weekly_classes: {
        Args: {
          p_days: number[]
          p_source: string
          p_weeks: number
          p_zone: string
        }
        Returns: Json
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
          is_demo: boolean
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
          proposal_at: string | null
          proposal_by: string | null
          proposal_label: string | null
          proposal_lat: number | null
          proposal_lng: number | null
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
      push_dispatch_wake: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      push_outbox_arm: { Args: Record<PropertyKey, never>; Returns: undefined }
      push_outbox_claim: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          id: number
          notification_id: string
        }[]
      }
      push_outbox_complete: {
        Args: {
          _delivered?: number[]
          _error?: string
          _failed?: number[]
          _retry?: number[]
        }
        Returns: undefined
      }
      push_outbox_sweep: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      remove_community_member: {
        Args: { _community: string; _user: string }
        Returns: undefined
      }
      report_event_payment: { Args: { p_event_id: string }; Returns: undefined }
      report_pro_payment: { Args: { p_order_id: string }; Returns: undefined }
      resolve_community_request: {
        Args: { p_announcement_id: string; p_resolved: boolean }
        Returns: undefined
      }
      respond_community_request: {
        Args: { _accept: boolean; _community: string; _user: string }
        Returns: undefined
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
          is_demo: boolean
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
          is_demo: boolean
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
          proposal_at: string | null
          proposal_by: string | null
          proposal_label: string | null
          proposal_lat: number | null
          proposal_lng: number | null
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
      review_community_event: {
        Args: { _decision: string; _event: string; _reason?: string }
        Returns: {
          capacity: number | null
          city: string | null
          community_id: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          ends_at: string | null
          external_event_id: string | null
          host_id: string
          id: string
          lat: number | null
          lng: number | null
          name: string
          place: string
          review_reason: string | null
          review_status: Database["public"]["Enums"]["event_review_status"]
          reviewed_at: string | null
          reviewed_by: string | null
          show_in_city: boolean
          starts_at: string
          status: Database["public"]["Enums"]["event_status"]
          submitted_by: string | null
          updated_at: string
          visibility: Database["public"]["Enums"]["event_visibility"]
        }
        SetofOptions: {
          from: "*"
          to: "events"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_event_payment: {
        Args: { p_confirm: boolean; p_event_id: string; p_user_id: string }
        Returns: undefined
      }
      review_pro_payment: {
        Args: { p_confirm: boolean; p_order_id: string }
        Returns: undefined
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
          is_demo: boolean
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
      set_community_role: {
        Args: { _community: string; _role: string; _user: string }
        Returns: string
      }
      set_pro_sales: {
        Args: {
          p_enabled: boolean
          p_payment_terms?: string
          p_support_contact?: string
        }
        Returns: undefined
      }
      transfer_community_ownership: {
        Args: { _community: string; _user: string }
        Returns: undefined
      }
    }
    Enums: {
      account_type: "user" | "business"
      app_role: "user" | "business" | "admin"
      community_discoverability: "visible_in_city" | "only_by_link"
      community_event_policy:
        | "managers_only"
        | "approved_members"
        | "all_members_moderated"
      community_join_policy: "open" | "approval_required" | "invite_only"
      community_visibility: "public" | "private"
      event_review_status: "draft" | "pending" | "approved" | "rejected"
      event_status: "active" | "cancelled"
      event_visibility: "public" | "invite"
      meeting_status:
        | "none"
        | "proposed"
        | "accepted"
        | "declined"
        | "completed"
      notification_kind:
        | "meeting_proposed"
        | "meeting_accepted"
        | "meeting_declined"
        | "event_time_changed"
        | "event_location_changed"
        | "event_cancelled"
        | "event_reminder"
        | "community_request_approved"
        | "community_announcement"
        | "community_event_created"
        | "community_member_live"
        | "connection_hi"
        | "meeting_change_proposed"
        | "community_event_approved"
        | "community_event_rejected"
      notification_priority: "critical" | "reminder" | "discovery"
      offer_kind: "offer" | "promo"
      place_status: "pending" | "approved" | "rejected"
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
      account_type: ["user", "business"],
      app_role: ["user", "business", "admin"],
      community_discoverability: ["visible_in_city", "only_by_link"],
      community_event_policy: [
        "managers_only",
        "approved_members",
        "all_members_moderated",
      ],
      community_join_policy: ["open", "approval_required", "invite_only"],
      community_visibility: ["public", "private"],
      event_review_status: ["draft", "pending", "approved", "rejected"],
      event_status: ["active", "cancelled"],
      event_visibility: ["public", "invite"],
      meeting_status: ["none", "proposed", "accepted", "declined", "completed"],
      notification_kind: [
        "meeting_proposed",
        "meeting_accepted",
        "meeting_declined",
        "event_time_changed",
        "event_location_changed",
        "event_cancelled",
        "event_reminder",
        "community_request_approved",
        "community_announcement",
        "community_event_created",
        "community_member_live",
        "connection_hi",
        "meeting_change_proposed",
        "community_event_approved",
        "community_event_rejected",
        "sports_ping_received",
        "sports_ping_response",
      ],
      notification_priority: ["critical", "reminder", "discovery"],
      offer_kind: ["offer", "promo"],
      place_status: ["pending", "approved", "rejected"],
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
