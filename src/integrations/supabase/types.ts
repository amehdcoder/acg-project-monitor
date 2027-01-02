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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      access_audit_log: {
        Row: {
          action: string
          created_at: string
          decision: string
          id: string
          metadata: NonNullable<Json>
          reason: string | null
          resource_id: string | null
          resource_type: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          decision: string
          id?: string
          metadata?: NonNullable<Json>
          reason?: string | null
          resource_id?: string | null
          resource_type: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          decision?: string
          id?: string
          metadata?: NonNullable<Json>
          reason?: string | null
          resource_id?: string | null
          resource_type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      account_audit_log: {
        Row: {
          actor_email: string | null
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
          success: boolean
          target_email: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          success?: boolean
          target_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          success?: boolean
          target_email?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      account_creation_emails: {
        Row: {
          created_at: string
          html: string | null
          id: string
          log_id: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          html?: string | null
          id?: string
          log_id: string
          subject?: string | null
        }
        Update: {
          created_at?: string
          html?: string | null
          id?: string
          log_id?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_creation_emails_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "account_creation_log"
            referencedColumns: ["id"]
          },
        ]
      }
      account_creation_log: {
        Row: {
          account_created: boolean
          created_at: string
          created_by: string | null
          designation: string | null
          designation_label: string | null
          email_sent: boolean
          error: string | null
          id: string
          recipient_email: string
          recipient_name: string | null
        }
        ComputedFields: never
        Insert: {
          account_created?: boolean
          created_at?: string
          created_by?: string | null
          designation?: string | null
          designation_label?: string | null
          email_sent?: boolean
          error?: string | null
          id?: string
          recipient_email: string
          recipient_name?: string | null
        }
        Update: {
          account_created?: boolean
          created_at?: string
          created_by?: string | null
          designation?: string | null
          designation_label?: string | null
          email_sent?: boolean
          error?: string | null
          id?: string
          recipient_email?: string
          recipient_name?: string | null
        }
        Relationships: []
      }
      account_creation_retry_queue: {
        Row: {
          attempts: number
          created_at: string
          designation: string
          designation_label: string | null
          email: string
          first_name: string
          id: string
          last_error: string | null
          last_name: string
          max_attempts: number
          next_retry_at: string
          requested_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          designation?: string
          designation_label?: string | null
          email: string
          first_name?: string
          id?: string
          last_error?: string | null
          last_name?: string
          max_attempts?: number
          next_retry_at?: string
          requested_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          designation?: string
          designation_label?: string | null
          email?: string
          first_name?: string
          id?: string
          last_error?: string | null
          last_name?: string
          max_attempts?: number
          next_retry_at?: string
          requested_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      acsm_duplicate_overrides: {
        Row: {
          created_at: string
          decision: string
          id: string
          project_id: string | null
          reason: string | null
          reviewed_by: string | null
          reviewed_by_name: string | null
          signature: string | null
          source_table: string
          submission_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decision: string
          id?: string
          project_id?: string | null
          reason?: string | null
          reviewed_by?: string | null
          reviewed_by_name?: string | null
          signature?: string | null
          source_table: string
          submission_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          decision?: string
          id?: string
          project_id?: string | null
          reason?: string | null
          reviewed_by?: string | null
          reviewed_by_name?: string | null
          signature?: string | null
          source_table?: string
          submission_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      acsm_reports: {
        Row: {
          achievement_pct: number | null
          actions_next_steps: string | null
          actual_achieved: number | null
          age_18_35: number | null
          age_35_plus: number | null
          age_under18: number | null
          category: string | null
          communication_channel: string | null
          community: string | null
          contribution_story: string | null
          created_at: string
          created_by: string | null
          data_source: string | null
          date_reported: string | null
          disaggregation: Json | null
          engagement_type: string | null
          evidence: Json | null
          female_count: number | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          indicator: string | null
          indicator_level: string | null
          key_challenges: string | null
          lga: string | null
          male_count: number | null
          narrative_progress: string | null
          project_id: string | null
          reach_type: string | null
          reporting_level: string | null
          reporting_period: string | null
          responsible_officer: string | null
          stakeholder_type: string | null
          state: string | null
          status: string | null
          submission_status: string
          target_value: number | null
          unit_of_measure: string | null
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          achievement_pct?: number | null
          actions_next_steps?: string | null
          actual_achieved?: number | null
          age_18_35?: number | null
          age_35_plus?: number | null
          age_under18?: number | null
          category?: string | null
          communication_channel?: string | null
          community?: string | null
          contribution_story?: string | null
          created_at?: string
          created_by?: string | null
          data_source?: string | null
          date_reported?: string | null
          disaggregation?: Json | null
          engagement_type?: string | null
          evidence?: Json | null
          female_count?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          indicator?: string | null
          indicator_level?: string | null
          key_challenges?: string | null
          lga?: string | null
          male_count?: number | null
          narrative_progress?: string | null
          project_id?: string | null
          reach_type?: string | null
          reporting_level?: string | null
          reporting_period?: string | null
          responsible_officer?: string | null
          stakeholder_type?: string | null
          state?: string | null
          status?: string | null
          submission_status?: string
          target_value?: number | null
          unit_of_measure?: string | null
          updated_at?: string
          ward?: string | null
        }
        Update: {
          achievement_pct?: number | null
          actions_next_steps?: string | null
          actual_achieved?: number | null
          age_18_35?: number | null
          age_35_plus?: number | null
          age_under18?: number | null
          category?: string | null
          communication_channel?: string | null
          community?: string | null
          contribution_story?: string | null
          created_at?: string
          created_by?: string | null
          data_source?: string | null
          date_reported?: string | null
          disaggregation?: Json | null
          engagement_type?: string | null
          evidence?: Json | null
          female_count?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          indicator?: string | null
          indicator_level?: string | null
          key_challenges?: string | null
          lga?: string | null
          male_count?: number | null
          narrative_progress?: string | null
          project_id?: string | null
          reach_type?: string | null
          reporting_level?: string | null
          reporting_period?: string | null
          responsible_officer?: string | null
          stakeholder_type?: string | null
          state?: string | null
          status?: string | null
          submission_status?: string
          target_value?: number | null
          unit_of_measure?: string | null
          updated_at?: string
          ward?: string | null
        }
        Relationships: []
      }
      active_calls: {
        Row: {
          call_type: string
          chat_group_id: string
          ended_at: string | null
          id: string
          is_active: boolean
          room_name: string
          started_at: string
          started_by: string
        }
        ComputedFields: never
        Insert: {
          call_type?: string
          chat_group_id: string
          ended_at?: string | null
          id?: string
          is_active?: boolean
          room_name: string
          started_at?: string
          started_by: string
        }
        Update: {
          call_type?: string
          chat_group_id?: string
          ended_at?: string | null
          id?: string
          is_active?: boolean
          room_name?: string
          started_at?: string
          started_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "active_calls_chat_group_id_fkey"
            columns: ["chat_group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_access_audit: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          id: string
          new_permissions: Json | null
          old_permissions: Json | null
          page_id: string
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          new_permissions?: Json | null
          old_permissions?: Json | null
          page_id: string
          target_user_id: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          new_permissions?: Json | null
          old_permissions?: Json | null
          page_id?: string
          target_user_id?: string
        }
        Relationships: []
      }
      admin_page_access: {
        Row: {
          created_at: string
          granted_by: string
          id: string
          page_id: string
          permissions: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by: string
          id?: string
          page_id: string
          permissions?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          id?: string
          page_id?: string
          permissions?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_surveillance_log: {
        Row: {
          action_description: string
          action_type: string
          actor_email: string
          actor_id: string
          actor_role: string
          created_at: string
          id: string
          ip_address: string | null
          metadata: Json | null
          target_entity: string | null
          target_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action_description: string
          action_type: string
          actor_email: string
          actor_id: string
          actor_role: string
          created_at?: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          target_entity?: string | null
          target_id?: string | null
          user_agent?: string | null
        }
        Update: {
          action_description?: string
          action_type?: string
          actor_email?: string
          actor_id?: string
          actor_role?: string
          created_at?: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          target_entity?: string | null
          target_id?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      admin_tasks: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          id: string
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          id?: string
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          id?: string
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      after_hours_submission_requests: {
        Row: {
          created_at: string
          form_label: string | null
          id: string
          payload: NonNullable<Json>
          project_id: string | null
          reason: string
          requested_by: string
          requested_by_name: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          target_table: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form_label?: string | null
          id?: string
          payload: NonNullable<Json>
          project_id?: string | null
          reason: string
          requested_by: string
          requested_by_name?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          target_table: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          form_label?: string | null
          id?: string
          payload?: NonNullable<Json>
          project_id?: string | null
          reason?: string
          requested_by?: string
          requested_by_name?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          target_table?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "after_hours_submission_requests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_analysis_notes: {
        Row: {
          chart: Json | null
          code: string | null
          conversation_id: string | null
          created_at: string
          created_by: string
          dataset_id: string | null
          dataset_name: string | null
          findings: string
          id: string
          project_id: string | null
          question: string | null
          scope_community: string | null
          scope_lga: string | null
          scope_state: string | null
          scope_ward: string | null
          stdout: string | null
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chart?: Json | null
          code?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string
          dataset_id?: string | null
          dataset_name?: string | null
          findings: string
          id?: string
          project_id?: string | null
          question?: string | null
          scope_community?: string | null
          scope_lga?: string | null
          scope_state?: string | null
          scope_ward?: string | null
          stdout?: string | null
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          chart?: Json | null
          code?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string
          dataset_id?: string | null
          dataset_name?: string | null
          findings?: string
          id?: string
          project_id?: string | null
          question?: string | null
          scope_community?: string | null
          scope_lga?: string | null
          scope_state?: string | null
          scope_ward?: string | null
          stdout?: string | null
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_analysis_notes_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "ai_datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_chat_conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_chat_feedback: {
        Row: {
          answer: string
          conversation_id: string | null
          correction: string | null
          created_at: string
          id: string
          message_id: string | null
          question: string
          rating: number
          reward: number
          signals: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string
          conversation_id?: string | null
          correction?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          question?: string
          rating?: number
          reward?: number
          signals?: NonNullable<Json>
          user_id: string
        }
        Update: {
          answer?: string
          conversation_id?: string | null
          correction?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          question?: string
          rating?: number
          reward?: number
          signals?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_chat_feedback_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_chat_feedback_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_chat_messages: {
        Row: {
          citations: NonNullable<Json>
          content: string
          conversation_id: string
          created_at: string
          followups: NonNullable<Json>
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          citations?: NonNullable<Json>
          content?: string
          conversation_id: string
          created_at?: string
          followups?: NonNullable<Json>
          id?: string
          role: string
          user_id: string
        }
        Update: {
          citations?: NonNullable<Json>
          content?: string
          conversation_id?: string
          created_at?: string
          followups?: NonNullable<Json>
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_chat_policy: {
        Row: {
          active: boolean
          answer: string | null
          avg_reward: number
          content: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          question: string | null
          reward_sum: number
          topic: string
          trials: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          answer?: string | null
          avg_reward?: number
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          question?: string | null
          reward_sum?: number
          topic?: string
          trials?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          answer?: string | null
          avg_reward?: number
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          question?: string | null
          reward_sum?: number
          topic?: string
          trials?: number
          updated_at?: string
        }
        Relationships: []
      }
      ai_datasets: {
        Row: {
          columns: NonNullable<Json>
          conversation_id: string | null
          created_at: string
          created_by: string
          file_type: string | null
          id: string
          kind: string
          name: string
          project_id: string | null
          row_count: number
          summary: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          columns?: NonNullable<Json>
          conversation_id?: string | null
          created_at?: string
          created_by?: string
          file_type?: string | null
          id?: string
          kind?: string
          name: string
          project_id?: string | null
          row_count?: number
          summary?: string | null
          updated_at?: string
        }
        Update: {
          columns?: NonNullable<Json>
          conversation_id?: string | null
          created_at?: string
          created_by?: string
          file_type?: string | null
          id?: string
          kind?: string
          name?: string
          project_id?: string | null
          row_count?: number
          summary?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ai_generated_media: {
        Row: {
          conversation_id: string | null
          created_at: string
          created_by: string
          id: string
          kind: string
          metadata: NonNullable<Json>
          model: string | null
          project_id: string | null
          prompt: string
          status: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          metadata?: NonNullable<Json>
          model?: string | null
          project_id?: string | null
          prompt: string
          status?: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          metadata?: NonNullable<Json>
          model?: string | null
          project_id?: string | null
          prompt?: string
          status?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: []
      }
      ai_memory_embeddings: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          embedding: string | null
          id: string
          is_shared: boolean
          kind: string
          metadata: NonNullable<Json>
          project_id: string | null
          source_id: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          embedding?: string | null
          id?: string
          is_shared?: boolean
          kind: string
          metadata?: NonNullable<Json>
          project_id?: string | null
          source_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          embedding?: string | null
          id?: string
          is_shared?: boolean
          kind?: string
          metadata?: NonNullable<Json>
          project_id?: string | null
          source_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ai_review_queue: {
        Row: {
          answer: string
          citations: number
          conversation_id: string | null
          created_at: string
          downvotes: number
          id: string
          message_id: string | null
          model: string
          policy_ids: NonNullable<Json>
          question: string
          question_class: string
          reason: string
          resolved_at: string | null
          reviewer_correction: string | null
          reviewer_id: string | null
          reward: number
          severity: number
          status: string
          submitted_by: string | null
          tier: string
        }
        ComputedFields: never
        Insert: {
          answer?: string
          citations?: number
          conversation_id?: string | null
          created_at?: string
          downvotes?: number
          id?: string
          message_id?: string | null
          model?: string
          policy_ids?: NonNullable<Json>
          question?: string
          question_class?: string
          reason?: string
          resolved_at?: string | null
          reviewer_correction?: string | null
          reviewer_id?: string | null
          reward?: number
          severity?: number
          status?: string
          submitted_by?: string | null
          tier?: string
        }
        Update: {
          answer?: string
          citations?: number
          conversation_id?: string | null
          created_at?: string
          downvotes?: number
          id?: string
          message_id?: string | null
          model?: string
          policy_ids?: NonNullable<Json>
          question?: string
          question_class?: string
          reason?: string
          resolved_at?: string | null
          reviewer_correction?: string | null
          reviewer_id?: string | null
          reward?: number
          severity?: number
          status?: string
          submitted_by?: string | null
          tier?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_review_queue_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_review_queue_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_route_stats: {
        Row: {
          avg_reward: number
          id: string
          model: string
          question_class: string
          reward_sum: number
          tier: string
          trials: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avg_reward?: number
          id?: string
          model?: string
          question_class: string
          reward_sum?: number
          tier: string
          trials?: number
          updated_at?: string
        }
        Update: {
          avg_reward?: number
          id?: string
          model?: string
          question_class?: string
          reward_sum?: number
          tier?: string
          trials?: number
          updated_at?: string
        }
        Relationships: []
      }
      antidepressant_stock: {
        Row: {
          created_at: string
          created_by: string | null
          drug_class: string
          drug_name: string
          facility_id: string
          id: string
          project_id: string | null
          quantity_on_hand: number
          reorder_level: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          drug_class?: string
          drug_name: string
          facility_id: string
          id?: string
          project_id?: string | null
          quantity_on_hand?: number
          reorder_level?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          drug_class?: string
          drug_name?: string
          facility_id?: string
          id?: string
          project_id?: string | null
          quantity_on_hand?: number
          reorder_level?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "antidepressant_stock_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          project_id: string
          revoked_at: string | null
          scopes: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          project_id: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          project_id?: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      app_update_notifications: {
        Row: {
          created_at: string
          created_by: string
          description: string
          id: string
          page_id: string
          title: string
          update_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description: string
          id?: string
          page_id: string
          title: string
          update_type?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          page_id?: string
          title?: string
          update_type?: string
        }
        Relationships: []
      }
      app_usage_tracking: {
        Row: {
          action: string
          created_at: string
          duration_seconds: number | null
          id: string
          metadata: Json | null
          page_id: string
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action?: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          metadata?: Json | null
          page_id: string
          session_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          metadata?: Json | null
          page_id?: string
          session_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      attendance_participants: {
        Row: {
          created_at: string
          email: string | null
          facility: string | null
          full_name: string
          id: string
          is_active: boolean
          lga: string | null
          organization: string | null
          participant_code: string
          phone: string | null
          photo_url: string | null
          project_id: string | null
          registered_by: string
          role: string | null
          sex: string | null
          state: string | null
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          facility?: string | null
          full_name: string
          id?: string
          is_active?: boolean
          lga?: string | null
          organization?: string | null
          participant_code: string
          phone?: string | null
          photo_url?: string | null
          project_id?: string | null
          registered_by?: string
          role?: string | null
          sex?: string | null
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          facility?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          lga?: string | null
          organization?: string | null
          participant_code?: string
          phone?: string | null
          photo_url?: string | null
          project_id?: string | null
          registered_by?: string
          role?: string | null
          sex?: string | null
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Relationships: []
      }
      attendance_records: {
        Row: {
          created_at: string
          id: string
          marked_at: string | null
          marked_by: string | null
          method: string | null
          participant_id: string
          remarks: string | null
          session_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          marked_at?: string | null
          marked_by?: string | null
          method?: string | null
          participant_id: string
          remarks?: string | null
          session_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          marked_at?: string | null
          marked_by?: string | null
          method?: string | null
          participant_id?: string
          remarks?: string | null
          session_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "attendance_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "attendance_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_sessions: {
        Row: {
          activity_name: string
          community: string | null
          created_at: string
          created_by: string | null
          description: string | null
          end_time: string | null
          expected_count: number | null
          facilitator: string | null
          id: string
          lga: string | null
          location: string | null
          project_id: string | null
          session_code: string
          session_date: string
          session_type: string
          start_time: string | null
          state: string | null
          status: string
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          activity_name: string
          community?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          expected_count?: number | null
          facilitator?: string | null
          id?: string
          lga?: string | null
          location?: string | null
          project_id?: string | null
          session_code: string
          session_date?: string
          session_type?: string
          start_time?: string | null
          state?: string | null
          status?: string
          updated_at?: string
          ward?: string | null
        }
        Update: {
          activity_name?: string
          community?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          expected_count?: number | null
          facilitator?: string | null
          id?: string
          lga?: string | null
          location?: string | null
          project_id?: string | null
          session_code?: string
          session_date?: string
          session_type?: string
          start_time?: string | null
          state?: string | null
          status?: string
          updated_at?: string
          ward?: string | null
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          admin_user_id: string
          created_at: string
          id: string
          metadata: Json | null
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_user_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          target_user_id: string
        }
        Update: {
          action?: string
          admin_user_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          target_user_id?: string
        }
        Relationships: []
      }
      beneficiaries: {
        Row: {
          case_id: string
          cdd_id: string | null
          created_at: string
          created_by: string
          facility_id: string | null
          full_name: string
          household_id: string | null
          household_role: string | null
          id: string
          latitude: number | null
          lga: string | null
          longitude: number | null
          module_id: string
          next_follow_up_date: string | null
          photo_url: string | null
          profile: NonNullable<Json>
          project_id: string
          referring_facility_id: string | null
          risk_level: string | null
          state: string | null
          status: string
          submission_uuid: string | null
          updated_at: string
          version: number
          village: string | null
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          case_id: string
          cdd_id?: string | null
          created_at?: string
          created_by?: string
          facility_id?: string | null
          full_name: string
          household_id?: string | null
          household_role?: string | null
          id?: string
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          module_id: string
          next_follow_up_date?: string | null
          photo_url?: string | null
          profile?: NonNullable<Json>
          project_id: string
          referring_facility_id?: string | null
          risk_level?: string | null
          state?: string | null
          status?: string
          submission_uuid?: string | null
          updated_at?: string
          version?: number
          village?: string | null
          ward?: string | null
        }
        Update: {
          case_id?: string
          cdd_id?: string | null
          created_at?: string
          created_by?: string
          facility_id?: string | null
          full_name?: string
          household_id?: string | null
          household_role?: string | null
          id?: string
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          module_id?: string
          next_follow_up_date?: string | null
          photo_url?: string | null
          profile?: NonNullable<Json>
          project_id?: string
          referring_facility_id?: string | null
          risk_level?: string | null
          state?: string | null
          status?: string
          submission_uuid?: string | null
          updated_at?: string
          version?: number
          village?: string | null
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "beneficiaries_cdd_id_fkey"
            columns: ["cdd_id"]
            isOneToOne: false
            referencedRelation: "mmdp_cdds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiaries_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiaries_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "beneficiary_households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiaries_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "programme_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiaries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiaries_referring_facility_id_fkey"
            columns: ["referring_facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_audit: {
        Row: {
          action: string
          actor_id: string
          beneficiary_id: string
          created_at: string
          field_name: string | null
          id: string
          new_value: string | null
          old_value: string | null
          project_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string
          beneficiary_id: string
          created_at?: string
          field_name?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          project_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          beneficiary_id?: string
          created_at?: string
          field_name?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_audit_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_audit_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_delete_requests: {
        Row: {
          beneficiary_id: string
          beneficiary_name: string
          case_id: string | null
          created_at: string
          id: string
          project_id: string
          reason: string | null
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_id: string
          beneficiary_name: string
          case_id?: string | null
          created_at?: string
          id?: string
          project_id: string
          reason?: string | null
          requested_by: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          beneficiary_id?: string
          beneficiary_name?: string
          case_id?: string | null
          created_at?: string
          id?: string
          project_id?: string
          reason?: string | null
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_delete_requests_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_home_visits: {
        Row: {
          action_taken: string | null
          assigned_name: string | null
          assigned_to: string | null
          beneficiary_id: string
          cdd_id: string | null
          created_at: string
          created_by: string
          due_date: string | null
          found_at_home: boolean | null
          id: string
          latitude: number | null
          longitude: number | null
          module_id: string | null
          next_appointment_date: string | null
          outcome: string | null
          outcome_notes: string | null
          project_id: string
          reasons: NonNullable<Json>
          reported_by: string | null
          risk_band: string | null
          risk_score: number | null
          status: string
          updated_at: string
          visited_at: string | null
          visited_on: string | null
          visitor_name: string | null
          visitor_role: string | null
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          assigned_name?: string | null
          assigned_to?: string | null
          beneficiary_id: string
          cdd_id?: string | null
          created_at?: string
          created_by?: string
          due_date?: string | null
          found_at_home?: boolean | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          module_id?: string | null
          next_appointment_date?: string | null
          outcome?: string | null
          outcome_notes?: string | null
          project_id: string
          reasons?: NonNullable<Json>
          reported_by?: string | null
          risk_band?: string | null
          risk_score?: number | null
          status?: string
          updated_at?: string
          visited_at?: string | null
          visited_on?: string | null
          visitor_name?: string | null
          visitor_role?: string | null
        }
        Update: {
          action_taken?: string | null
          assigned_name?: string | null
          assigned_to?: string | null
          beneficiary_id?: string
          cdd_id?: string | null
          created_at?: string
          created_by?: string
          due_date?: string | null
          found_at_home?: boolean | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          module_id?: string | null
          next_appointment_date?: string | null
          outcome?: string | null
          outcome_notes?: string | null
          project_id?: string
          reasons?: NonNullable<Json>
          reported_by?: string | null
          risk_band?: string | null
          risk_score?: number | null
          status?: string
          updated_at?: string
          visited_at?: string | null
          visited_on?: string | null
          visitor_name?: string | null
          visitor_role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_home_visits_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_home_visits_cdd_id_fkey"
            columns: ["cdd_id"]
            isOneToOne: false
            referencedRelation: "mmdp_cdds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_home_visits_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "programme_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_home_visits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_households: {
        Row: {
          created_at: string
          created_by: string
          head_name: string | null
          household_code: string
          household_size: number
          id: string
          latitude: number | null
          lga: string | null
          longitude: number | null
          module_id: string | null
          name: string | null
          notes: string | null
          project_id: string
          state: string | null
          updated_at: string
          village: string | null
          ward: string | null
          wash_source_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          head_name?: string | null
          household_code: string
          household_size?: number
          id?: string
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          module_id?: string | null
          name?: string | null
          notes?: string | null
          project_id: string
          state?: string | null
          updated_at?: string
          village?: string | null
          ward?: string | null
          wash_source_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          head_name?: string | null
          household_code?: string
          household_size?: number
          id?: string
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          module_id?: string | null
          name?: string | null
          notes?: string | null
          project_id?: string
          state?: string | null
          updated_at?: string
          village?: string | null
          ward?: string | null
          wash_source_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_households_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "programme_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_households_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_households_wash_source_id_fkey"
            columns: ["wash_source_id"]
            isOneToOne: false
            referencedRelation: "community_wash_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_lesion_assessments: {
        Row: {
          analysis: NonNullable<Json>
          area_fraction: number | null
          area_mm2: number | null
          assessed_on: string
          beneficiary_id: string
          body_site: string | null
          component_key: string | null
          condition: string
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_stage: number | null
          confirmed_stage_label: string | null
          created_at: string
          created_by: string
          features: Json | null
          id: string
          image_path: string | null
          model_confidence: number | null
          model_stage: number | null
          module_id: string | null
          notes: string | null
          percent_change: number | null
          project_id: string
          redness_index: number | null
          reference_mm: number | null
          service_id: string | null
          stage: number | null
          stage_label: string | null
          updated_at: string
          width_fraction: number | null
        }
        ComputedFields: never
        Insert: {
          analysis?: NonNullable<Json>
          area_fraction?: number | null
          area_mm2?: number | null
          assessed_on?: string
          beneficiary_id: string
          body_site?: string | null
          component_key?: string | null
          condition?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_stage?: number | null
          confirmed_stage_label?: string | null
          created_at?: string
          created_by?: string
          features?: Json | null
          id?: string
          image_path?: string | null
          model_confidence?: number | null
          model_stage?: number | null
          module_id?: string | null
          notes?: string | null
          percent_change?: number | null
          project_id: string
          redness_index?: number | null
          reference_mm?: number | null
          service_id?: string | null
          stage?: number | null
          stage_label?: string | null
          updated_at?: string
          width_fraction?: number | null
        }
        Update: {
          analysis?: NonNullable<Json>
          area_fraction?: number | null
          area_mm2?: number | null
          assessed_on?: string
          beneficiary_id?: string
          body_site?: string | null
          component_key?: string | null
          condition?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_stage?: number | null
          confirmed_stage_label?: string | null
          created_at?: string
          created_by?: string
          features?: Json | null
          id?: string
          image_path?: string | null
          model_confidence?: number | null
          model_stage?: number | null
          module_id?: string | null
          notes?: string | null
          percent_change?: number | null
          project_id?: string
          redness_index?: number | null
          reference_mm?: number | null
          service_id?: string | null
          stage?: number | null
          stage_label?: string | null
          updated_at?: string
          width_fraction?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_lesion_assessments_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_lesion_assessments_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "programme_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_lesion_assessments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_lesion_assessments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "beneficiary_services"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_pathway_submissions: {
        Row: {
          account_id: string
          activity_date: string
          created_at: string
          id: string
          notes: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          service_id: string | null
          stage: string
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          activity_date: string
          created_at?: string
          id?: string
          notes: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_id?: string | null
          stage: string
          status?: string
        }
        Update: {
          account_id?: string
          activity_date?: string
          created_at?: string
          id?: string
          notes?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_id?: string | null
          stage?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_pathway_submissions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "beneficiary_portal_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_pathway_submissions_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "beneficiary_services"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_portal_accounts: {
        Row: {
          active: boolean
          beneficiary_id: string
          id: string
          project_id: string
          user_id: string
          verified_at: string
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          beneficiary_id: string
          id?: string
          project_id: string
          user_id: string
          verified_at?: string
          verified_by: string
        }
        Update: {
          active?: boolean
          beneficiary_id?: string
          id?: string
          project_id?: string
          user_id?: string
          verified_at?: string
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_portal_accounts_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: true
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_portal_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_portal_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_referrals: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          beneficiary_id: string
          clinical_summary: string | null
          component_key: string | null
          created_at: string
          created_by: string
          followup_date: string | null
          followup_location: string | null
          followup_time: string | null
          from_facility_id: string | null
          id: string
          notes: string | null
          outcome: string
          outcome_notes: string | null
          outcome_recorded_at: string | null
          outcome_recorded_by: string | null
          project_id: string
          reason: string | null
          referral_date: string
          referred_to: string
          status: string
          submission_uuid: string | null
          to_facility_id: string | null
          transferred_at: string | null
          updated_at: string
          urgency: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          beneficiary_id: string
          clinical_summary?: string | null
          component_key?: string | null
          created_at?: string
          created_by?: string
          followup_date?: string | null
          followup_location?: string | null
          followup_time?: string | null
          from_facility_id?: string | null
          id?: string
          notes?: string | null
          outcome?: string
          outcome_notes?: string | null
          outcome_recorded_at?: string | null
          outcome_recorded_by?: string | null
          project_id: string
          reason?: string | null
          referral_date?: string
          referred_to: string
          status?: string
          submission_uuid?: string | null
          to_facility_id?: string | null
          transferred_at?: string | null
          updated_at?: string
          urgency?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          beneficiary_id?: string
          clinical_summary?: string | null
          component_key?: string | null
          created_at?: string
          created_by?: string
          followup_date?: string | null
          followup_location?: string | null
          followup_time?: string | null
          from_facility_id?: string | null
          id?: string
          notes?: string | null
          outcome?: string
          outcome_notes?: string | null
          outcome_recorded_at?: string | null
          outcome_recorded_by?: string | null
          project_id?: string
          reason?: string | null
          referral_date?: string
          referred_to?: string
          status?: string
          submission_uuid?: string | null
          to_facility_id?: string | null
          transferred_at?: string | null
          updated_at?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_referrals_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_referrals_from_facility_id_fkey"
            columns: ["from_facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_referrals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_referrals_to_facility_id_fkey"
            columns: ["to_facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_services: {
        Row: {
          beneficiary_id: string
          component_key: string
          created_at: string
          data: NonNullable<Json>
          id: string
          module_id: string
          project_id: string
          recorded_by: string
          result: string | null
          service_date: string
          service_name: string | null
          status: string
          submission_uuid: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_id: string
          component_key: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          module_id: string
          project_id: string
          recorded_by?: string
          result?: string | null
          service_date?: string
          service_name?: string | null
          status?: string
          submission_uuid?: string | null
          updated_at?: string
        }
        Update: {
          beneficiary_id?: string
          component_key?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          module_id?: string
          project_id?: string
          recorded_by?: string
          result?: string | null
          service_date?: string
          service_name?: string | null
          status?: string
          submission_uuid?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_services_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_services_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "programme_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_services_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      bloomberg_local_form_audit: {
        Row: {
          created_at: string
          days_worked: number
          device_id: string
          device_label: string | null
          drafts: number
          drafts_screenshot_path: string | null
          id: string
          last_activity_at: string | null
          ready_screenshot_path: string | null
          ready_to_send: number
          snapshot_captured_at: string | null
          submitted: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days_worked?: number
          device_id?: string
          device_label?: string | null
          drafts?: number
          drafts_screenshot_path?: string | null
          id?: string
          last_activity_at?: string | null
          ready_screenshot_path?: string | null
          ready_to_send?: number
          snapshot_captured_at?: string | null
          submitted?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          days_worked?: number
          device_id?: string
          device_label?: string | null
          drafts?: number
          drafts_screenshot_path?: string | null
          id?: string
          last_activity_at?: string | null
          ready_screenshot_path?: string | null
          ready_to_send?: number
          snapshot_captured_at?: string | null
          submitted?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bloomberg_school_baselines: {
        Row: {
          baseline_notes: string | null
          created_at: string
          data_quality_flag: string | null
          grand_total: number | null
          jss1_female: number | null
          jss1_male: number | null
          jss1_total: number | null
          jss2_female: number | null
          jss2_male: number | null
          jss2_total: number | null
          jss3_female: number | null
          jss3_male: number | null
          jss3_total: number | null
          p1_female: number | null
          p1_male: number | null
          p1_total: number | null
          p2_female: number | null
          p2_male: number | null
          p2_total: number | null
          p3_female: number | null
          p3_male: number | null
          p3_total: number | null
          p4_female: number | null
          p4_male: number | null
          p4_total: number | null
          p5_female: number | null
          p5_male: number | null
          p5_total: number | null
          p6_female: number | null
          p6_male: number | null
          p6_total: number | null
          school_key: string
          ss1_female: number | null
          ss1_male: number | null
          ss1_total: number | null
          ss2_female: number | null
          ss2_male: number | null
          ss2_total: number | null
          ss3_female: number | null
          ss3_male: number | null
          ss3_total: number | null
          total_female: number | null
          total_male: number | null
        }
        ComputedFields: never
        Insert: {
          baseline_notes?: string | null
          created_at?: string
          data_quality_flag?: string | null
          grand_total?: number | null
          jss1_female?: number | null
          jss1_male?: number | null
          jss1_total?: number | null
          jss2_female?: number | null
          jss2_male?: number | null
          jss2_total?: number | null
          jss3_female?: number | null
          jss3_male?: number | null
          jss3_total?: number | null
          p1_female?: number | null
          p1_male?: number | null
          p1_total?: number | null
          p2_female?: number | null
          p2_male?: number | null
          p2_total?: number | null
          p3_female?: number | null
          p3_male?: number | null
          p3_total?: number | null
          p4_female?: number | null
          p4_male?: number | null
          p4_total?: number | null
          p5_female?: number | null
          p5_male?: number | null
          p5_total?: number | null
          p6_female?: number | null
          p6_male?: number | null
          p6_total?: number | null
          school_key: string
          ss1_female?: number | null
          ss1_male?: number | null
          ss1_total?: number | null
          ss2_female?: number | null
          ss2_male?: number | null
          ss2_total?: number | null
          ss3_female?: number | null
          ss3_male?: number | null
          ss3_total?: number | null
          total_female?: number | null
          total_male?: number | null
        }
        Update: {
          baseline_notes?: string | null
          created_at?: string
          data_quality_flag?: string | null
          grand_total?: number | null
          jss1_female?: number | null
          jss1_male?: number | null
          jss1_total?: number | null
          jss2_female?: number | null
          jss2_male?: number | null
          jss2_total?: number | null
          jss3_female?: number | null
          jss3_male?: number | null
          jss3_total?: number | null
          p1_female?: number | null
          p1_male?: number | null
          p1_total?: number | null
          p2_female?: number | null
          p2_male?: number | null
          p2_total?: number | null
          p3_female?: number | null
          p3_male?: number | null
          p3_total?: number | null
          p4_female?: number | null
          p4_male?: number | null
          p4_total?: number | null
          p5_female?: number | null
          p5_male?: number | null
          p5_total?: number | null
          p6_female?: number | null
          p6_male?: number | null
          p6_total?: number | null
          school_key?: string
          ss1_female?: number | null
          ss1_male?: number | null
          ss1_total?: number | null
          ss2_female?: number | null
          ss2_male?: number | null
          ss2_total?: number | null
          ss3_female?: number | null
          ss3_male?: number | null
          ss3_total?: number | null
          total_female?: number | null
          total_male?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bloomberg_school_baselines_school_key_fkey"
            columns: ["school_key"]
            isOneToOne: true
            referencedRelation: "bloomberg_schools"
            referencedColumns: ["school_key"]
          },
        ]
      }
      bloomberg_schools: {
        Row: {
          baseline_scope: string | null
          created_at: string
          label: string | null
          lga: string | null
          lga_label: string | null
          location: string | null
          location_label: string | null
          ownership: string | null
          school_code: string | null
          school_key: string
          school_level: string | null
          school_name: string
          school_type: string | null
          state: string | null
          state_label: string | null
          ward: string | null
          ward_label: string | null
        }
        ComputedFields: never
        Insert: {
          baseline_scope?: string | null
          created_at?: string
          label?: string | null
          lga?: string | null
          lga_label?: string | null
          location?: string | null
          location_label?: string | null
          ownership?: string | null
          school_code?: string | null
          school_key: string
          school_level?: string | null
          school_name: string
          school_type?: string | null
          state?: string | null
          state_label?: string | null
          ward?: string | null
          ward_label?: string | null
        }
        Update: {
          baseline_scope?: string | null
          created_at?: string
          label?: string | null
          lga?: string | null
          lga_label?: string | null
          location?: string | null
          location_label?: string | null
          ownership?: string | null
          school_code?: string | null
          school_key?: string
          school_level?: string | null
          school_name?: string
          school_type?: string | null
          state?: string | null
          state_label?: string | null
          ward?: string | null
          ward_label?: string | null
        }
        Relationships: []
      }
      bloomberg_validations: {
        Row: {
          client_submitted_at: string | null
          created_at: string
          enrolment: NonNullable<Json>
          evidence: NonNullable<Json>
          gps_accuracy: number | null
          gps_lat: number | null
          gps_lng: number | null
          grand_total: number | null
          id: string
          lga: string | null
          location: string | null
          ownership: string | null
          remarks: string | null
          school_code: string | null
          school_key: string | null
          school_level: string | null
          school_name: string | null
          school_type: string | null
          specified_locations: NonNullable<Json>
          state: string | null
          status: string
          submission_uuid: string | null
          submitted_at: string
          total_female: number | null
          total_male: number | null
          updated_at: string
          validator_id: string
          verification: NonNullable<Json>
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          client_submitted_at?: string | null
          created_at?: string
          enrolment?: NonNullable<Json>
          evidence?: NonNullable<Json>
          gps_accuracy?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          grand_total?: number | null
          id?: string
          lga?: string | null
          location?: string | null
          ownership?: string | null
          remarks?: string | null
          school_code?: string | null
          school_key?: string | null
          school_level?: string | null
          school_name?: string | null
          school_type?: string | null
          specified_locations?: NonNullable<Json>
          state?: string | null
          status?: string
          submission_uuid?: string | null
          submitted_at?: string
          total_female?: number | null
          total_male?: number | null
          updated_at?: string
          validator_id: string
          verification?: NonNullable<Json>
          ward?: string | null
        }
        Update: {
          client_submitted_at?: string | null
          created_at?: string
          enrolment?: NonNullable<Json>
          evidence?: NonNullable<Json>
          gps_accuracy?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          grand_total?: number | null
          id?: string
          lga?: string | null
          location?: string | null
          ownership?: string | null
          remarks?: string | null
          school_code?: string | null
          school_key?: string | null
          school_level?: string | null
          school_name?: string | null
          school_type?: string | null
          specified_locations?: NonNullable<Json>
          state?: string | null
          status?: string
          submission_uuid?: string | null
          submitted_at?: string
          total_female?: number | null
          total_male?: number | null
          updated_at?: string
          validator_id?: string
          verification?: NonNullable<Json>
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bloomberg_validations_school_key_fkey"
            columns: ["school_key"]
            isOneToOne: false
            referencedRelation: "bloomberg_schools"
            referencedColumns: ["school_key"]
          },
        ]
      }
      bmz_monitoring: {
        Row: {
          action_points: string | null
          cadre: string | null
          challenges: NonNullable<Json>
          client_submitted_at: string | null
          community_ward: string | null
          compliance_score: number | null
          created_at: string
          date_of_visit: string | null
          eye_poster: string | null
          gatherings_count: number | null
          gps_accuracy: number | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          last_training_date: string | null
          lga: string | null
          linked_facility: string | null
          monitor_id: string
          no_referrals: boolean | null
          num_referrals: number | null
          primary_activities: NonNullable<Json>
          primary_activity_other: string | null
          readiness_band: string | null
          referrals_evidence: boolean | null
          refresher_status: string | null
          register_reason: string | null
          register_updated: boolean | null
          respondent_name: string | null
          respondent_sig_date: string | null
          screening_kits: string | null
          sex: string | null
          state: string | null
          state_supervisor: string | null
          status: string
          submission_uuid: string | null
          suggestions: NonNullable<Json>
          supervisor_comments: string | null
          supervisor_name: string | null
          supervisor_sig_date: string | null
          total_screened: number | null
          trained_eye_care: boolean | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_points?: string | null
          cadre?: string | null
          challenges?: NonNullable<Json>
          client_submitted_at?: string | null
          community_ward?: string | null
          compliance_score?: number | null
          created_at?: string
          date_of_visit?: string | null
          eye_poster?: string | null
          gatherings_count?: number | null
          gps_accuracy?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          last_training_date?: string | null
          lga?: string | null
          linked_facility?: string | null
          monitor_id?: string
          no_referrals?: boolean | null
          num_referrals?: number | null
          primary_activities?: NonNullable<Json>
          primary_activity_other?: string | null
          readiness_band?: string | null
          referrals_evidence?: boolean | null
          refresher_status?: string | null
          register_reason?: string | null
          register_updated?: boolean | null
          respondent_name?: string | null
          respondent_sig_date?: string | null
          screening_kits?: string | null
          sex?: string | null
          state?: string | null
          state_supervisor?: string | null
          status?: string
          submission_uuid?: string | null
          suggestions?: NonNullable<Json>
          supervisor_comments?: string | null
          supervisor_name?: string | null
          supervisor_sig_date?: string | null
          total_screened?: number | null
          trained_eye_care?: boolean | null
          updated_at?: string
        }
        Update: {
          action_points?: string | null
          cadre?: string | null
          challenges?: NonNullable<Json>
          client_submitted_at?: string | null
          community_ward?: string | null
          compliance_score?: number | null
          created_at?: string
          date_of_visit?: string | null
          eye_poster?: string | null
          gatherings_count?: number | null
          gps_accuracy?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          last_training_date?: string | null
          lga?: string | null
          linked_facility?: string | null
          monitor_id?: string
          no_referrals?: boolean | null
          num_referrals?: number | null
          primary_activities?: NonNullable<Json>
          primary_activity_other?: string | null
          readiness_band?: string | null
          referrals_evidence?: boolean | null
          refresher_status?: string | null
          register_reason?: string | null
          register_updated?: boolean | null
          respondent_name?: string | null
          respondent_sig_date?: string | null
          screening_kits?: string | null
          sex?: string | null
          state?: string | null
          state_supervisor?: string | null
          status?: string
          submission_uuid?: string | null
          suggestions?: NonNullable<Json>
          supervisor_comments?: string | null
          supervisor_name?: string | null
          supervisor_sig_date?: string | null
          total_screened?: number | null
          trained_eye_care?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
      bmz_project_assignments: {
        Row: {
          added_by: string | null
          created_at: string
          id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          id?: string
          project_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bmz_project_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_flags: {
        Row: {
          beneficiary_id: string
          case_id: string | null
          cells: NonNullable<Json>
          first_flagged_at: string
          flag_note: string | null
          flagged_by: string | null
          id: string
          last_flagged_at: string
          level: string
          module_id: string
          project_id: string
          reason_code: string | null
          reason_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          row_score: number
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_id: string
          case_id?: string | null
          cells?: NonNullable<Json>
          first_flagged_at?: string
          flag_note?: string | null
          flagged_by?: string | null
          id?: string
          last_flagged_at?: string
          level?: string
          module_id: string
          project_id: string
          reason_code?: string | null
          reason_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          row_score?: number
          source?: string
          status?: string
        }
        Update: {
          beneficiary_id?: string
          case_id?: string | null
          cells?: NonNullable<Json>
          first_flagged_at?: string
          flag_note?: string | null
          flagged_by?: string | null
          id?: string
          last_flagged_at?: string
          level?: string
          module_id?: string
          project_id?: string
          reason_code?: string | null
          reason_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          row_score?: number
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "brain_flags_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brain_flags_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "programme_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_models: {
        Row: {
          brain_key: string
          checkpoint: NonNullable<Json>
          columns: number
          corpus_rows: number
          module_id: string
          project_id: string
          server_lease_until: string | null
          server_steps: number
          server_trained_at: string | null
          steps: number
          updated_at: string
          updated_by: string | null
          val_loss: number | null
        }
        ComputedFields: never
        Insert: {
          brain_key: string
          checkpoint: NonNullable<Json>
          columns?: number
          corpus_rows?: number
          module_id: string
          project_id: string
          server_lease_until?: string | null
          server_steps?: number
          server_trained_at?: string | null
          steps?: number
          updated_at?: string
          updated_by?: string | null
          val_loss?: number | null
        }
        Update: {
          brain_key?: string
          checkpoint?: NonNullable<Json>
          columns?: number
          corpus_rows?: number
          module_id?: string
          project_id?: string
          server_lease_until?: string | null
          server_steps?: number
          server_trained_at?: string | null
          steps?: number
          updated_at?: string
          updated_by?: string | null
          val_loss?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "brain_models_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "programme_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      case_activities: {
        Row: {
          activity_type: string
          case_id: string
          changes: Json | null
          created_at: string
          form_submission_id: string | null
          id: string
          notes: string | null
          performed_at: string
          performed_by: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          case_id: string
          changes?: Json | null
          created_at?: string
          form_submission_id?: string | null
          id?: string
          notes?: string | null
          performed_at?: string
          performed_by: string
        }
        Update: {
          activity_type?: string
          case_id?: string
          changes?: Json | null
          created_at?: string
          form_submission_id?: string | null
          id?: string
          notes?: string | null
          performed_at?: string
          performed_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "case_activities_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_activities_form_submission_id_fkey"
            columns: ["form_submission_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_activities_form_submission_id_fkey"
            columns: ["form_submission_id"]
            isOneToOne: false
            referencedRelation: "v_form_submissions_enriched"
            referencedColumns: ["id"]
          },
        ]
      }
      case_attachments: {
        Row: {
          case_id: string
          created_at: string
          file_name: string
          file_type: string | null
          file_url: string
          id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          file_name: string
          file_type?: string | null
          file_url: string
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          case_id?: string
          created_at?: string
          file_name?: string
          file_type?: string | null
          file_url?: string
          id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "case_attachments_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      case_notes: {
        Row: {
          attachment_url: string | null
          author_id: string | null
          case_id: string
          created_at: string
          id: string
          note: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          attachment_url?: string | null
          author_id?: string | null
          case_id: string
          created_at?: string
          id?: string
          note: string
          visibility?: string
        }
        Update: {
          attachment_url?: string | null
          author_id?: string | null
          case_id?: string
          created_at?: string
          id?: string
          note?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "case_notes_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      case_permissions: {
        Row: {
          case_id: string
          created_at: string
          granted_by: string | null
          id: string
          share_level: string
          shared_with_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          granted_by?: string | null
          id?: string
          share_level?: string
          shared_with_user_id?: string | null
        }
        Update: {
          case_id?: string
          created_at?: string
          granted_by?: string | null
          id?: string
          share_level?: string
          shared_with_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "case_permissions_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      case_referrals: {
        Row: {
          accepted_by: string | null
          assigned_to: string | null
          case_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          destination: string | null
          expected_date: string | null
          id: string
          notes: string | null
          priority: string | null
          reason: string | null
          referral_type: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_by?: string | null
          assigned_to?: string | null
          case_id: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          destination?: string | null
          expected_date?: string | null
          id?: string
          notes?: string | null
          priority?: string | null
          reason?: string | null
          referral_type?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_by?: string | null
          assigned_to?: string | null
          case_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          destination?: string | null
          expected_date?: string | null
          id?: string
          notes?: string | null
          priority?: string | null
          reason?: string | null
          referral_type?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "case_referrals_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      case_relationships: {
        Row: {
          child_case_id: string
          created_at: string
          created_by: string | null
          id: string
          parent_case_id: string
          relationship_type: string
        }
        ComputedFields: never
        Insert: {
          child_case_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          parent_case_id: string
          relationship_type?: string
        }
        Update: {
          child_case_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          parent_case_id?: string
          relationship_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "case_relationships_child_case_id_fkey"
            columns: ["child_case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_relationships_parent_case_id_fkey"
            columns: ["parent_case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      case_status_history: {
        Row: {
          case_id: string
          changed_by: string | null
          created_at: string
          id: string
          new_status: string
          old_status: string | null
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          case_id: string
          changed_by?: string | null
          created_at?: string
          id?: string
          new_status: string
          old_status?: string | null
          reason?: string | null
        }
        Update: {
          case_id?: string
          changed_by?: string | null
          created_at?: string
          id?: string
          new_status?: string
          old_status?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "case_status_history_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      case_tasks: {
        Row: {
          assigned_to: string | null
          case_id: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          case_id: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          case_id?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "case_tasks_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      case_types: {
        Row: {
          color: string | null
          created_at: string
          created_by: string
          description: string | null
          follow_up_schedule: Json | null
          icon: string | null
          id: string
          label: string
          name: string
          project_id: string
          properties: Json | null
          sharing_default: string | null
          status_workflow: Json | null
          updated_at: string
          workflow_rules: Json | null
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          follow_up_schedule?: Json | null
          icon?: string | null
          id?: string
          label: string
          name: string
          project_id: string
          properties?: Json | null
          sharing_default?: string | null
          status_workflow?: Json | null
          updated_at?: string
          workflow_rules?: Json | null
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          follow_up_schedule?: Json | null
          icon?: string | null
          id?: string
          label?: string
          name?: string
          project_id?: string
          properties?: Json | null
          sharing_default?: string | null
          status_workflow?: Json | null
          updated_at?: string
          workflow_rules?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "case_types_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      cases: {
        Row: {
          case_type_id: string
          client_submitted_at: string | null
          closed_at: string | null
          closed_by: string | null
          closure_reason: string | null
          created_at: string
          id: string
          last_modified_at: string
          last_modified_by: string
          name: string
          next_follow_up_date: string | null
          opened_at: string
          opened_by: string
          owner_id: string
          parent_case_id: string | null
          project_id: string
          properties: Json | null
          reference_code: string | null
          risk_level: string | null
          sharing_level: string | null
          status: string
          submission_uuid: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          case_type_id: string
          client_submitted_at?: string | null
          closed_at?: string | null
          closed_by?: string | null
          closure_reason?: string | null
          created_at?: string
          id?: string
          last_modified_at?: string
          last_modified_by: string
          name: string
          next_follow_up_date?: string | null
          opened_at?: string
          opened_by: string
          owner_id: string
          parent_case_id?: string | null
          project_id: string
          properties?: Json | null
          reference_code?: string | null
          risk_level?: string | null
          sharing_level?: string | null
          status?: string
          submission_uuid?: string | null
          version?: number
        }
        Update: {
          case_type_id?: string
          client_submitted_at?: string | null
          closed_at?: string | null
          closed_by?: string | null
          closure_reason?: string | null
          created_at?: string
          id?: string
          last_modified_at?: string
          last_modified_by?: string
          name?: string
          next_follow_up_date?: string | null
          opened_at?: string
          opened_by?: string
          owner_id?: string
          parent_case_id?: string | null
          project_id?: string
          properties?: Json | null
          reference_code?: string | null
          risk_level?: string | null
          sharing_level?: string | null
          status?: string
          submission_uuid?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "cases_case_type_id_fkey"
            columns: ["case_type_id"]
            isOneToOne: false
            referencedRelation: "case_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cases_parent_case_id_fkey"
            columns: ["parent_case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cases_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      ces_audit_log: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          lat: number | null
          lng: number | null
          payload: Json | null
          survey_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          payload?: Json | null
          survey_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          payload?: Json | null
          survey_id?: string
        }
        Relationships: []
      }
      ces_capture_sessions: {
        Row: {
          area_name: string | null
          bounds: Json | null
          campaign_type: string | null
          capture_status: string
          center_lat: number | null
          center_lng: number | null
          created_at: string
          created_by: string
          description: string | null
          form_id: string | null
          household_count: number
          id: string
          keyframe_count: number
          lga: string | null
          name: string
          perimeter_coords: Json | null
          project_id: string
          state: string | null
          updated_at: string
          version: number
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          area_name?: string | null
          bounds?: Json | null
          campaign_type?: string | null
          capture_status?: string
          center_lat?: number | null
          center_lng?: number | null
          created_at?: string
          created_by: string
          description?: string | null
          form_id?: string | null
          household_count?: number
          id?: string
          keyframe_count?: number
          lga?: string | null
          name: string
          perimeter_coords?: Json | null
          project_id: string
          state?: string | null
          updated_at?: string
          version?: number
          ward?: string | null
        }
        Update: {
          area_name?: string | null
          bounds?: Json | null
          campaign_type?: string | null
          capture_status?: string
          center_lat?: number | null
          center_lng?: number | null
          created_at?: string
          created_by?: string
          description?: string | null
          form_id?: string | null
          household_count?: number
          id?: string
          keyframe_count?: number
          lga?: string | null
          name?: string
          perimeter_coords?: Json | null
          project_id?: string
          state?: string | null
          updated_at?: string
          version?: number
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ces_capture_sessions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ces_capture_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      ces_feature_labels: {
        Row: {
          confidence: number | null
          corrected_label: string
          created_at: string
          created_by: string
          feature_id: string
          feature_type: string
          geometry: NonNullable<Json>
          id: string
          notes: string | null
          original_label: string
          survey_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confidence?: number | null
          corrected_label: string
          created_at?: string
          created_by: string
          feature_id: string
          feature_type: string
          geometry?: NonNullable<Json>
          id?: string
          notes?: string | null
          original_label: string
          survey_id: string
          updated_at?: string
        }
        Update: {
          confidence?: number | null
          corrected_label?: string
          created_at?: string
          created_by?: string
          feature_id?: string
          feature_type?: string
          geometry?: NonNullable<Json>
          id?: string
          notes?: string | null
          original_label?: string
          survey_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ces_feature_labels_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "ces_surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      ces_fenced_communities: {
        Row: {
          area_m2: number | null
          center_lat: number | null
          center_lng: number | null
          community_name: string
          created_at: string
          created_by: string
          flhf_name: string | null
          id: string
          lga: string | null
          perimeter_coords: NonNullable<Json>
          project_id: string
          settlement_name: string | null
          source_session_id: string | null
          source_survey_id: string | null
          state: string | null
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          area_m2?: number | null
          center_lat?: number | null
          center_lng?: number | null
          community_name: string
          created_at?: string
          created_by: string
          flhf_name?: string | null
          id?: string
          lga?: string | null
          perimeter_coords?: NonNullable<Json>
          project_id: string
          settlement_name?: string | null
          source_session_id?: string | null
          source_survey_id?: string | null
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Update: {
          area_m2?: number | null
          center_lat?: number | null
          center_lng?: number | null
          community_name?: string
          created_at?: string
          created_by?: string
          flhf_name?: string | null
          id?: string
          lga?: string | null
          perimeter_coords?: NonNullable<Json>
          project_id?: string
          settlement_name?: string | null
          source_session_id?: string | null
          source_survey_id?: string | null
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Relationships: []
      }
      ces_gap_clusters: {
        Row: {
          absent_count: number
          ai_confidence_score: number
          ai_label: string | null
          centroid_lat: number
          centroid_lng: number
          cluster_key: string
          created_at: string
          dominant_cause: string
          household_count: number
          household_ids: NonNullable<Json>
          id: string
          not_treated_count: number
          project_id: string | null
          recommended_action: string | null
          refused_count: number
          status: string
          survey_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          absent_count?: number
          ai_confidence_score?: number
          ai_label?: string | null
          centroid_lat: number
          centroid_lng: number
          cluster_key: string
          created_at?: string
          dominant_cause: string
          household_count: number
          household_ids?: NonNullable<Json>
          id?: string
          not_treated_count?: number
          project_id?: string | null
          recommended_action?: string | null
          refused_count?: number
          status?: string
          survey_id?: string | null
          updated_at?: string
        }
        Update: {
          absent_count?: number
          ai_confidence_score?: number
          ai_label?: string | null
          centroid_lat?: number
          centroid_lng?: number
          cluster_key?: string
          created_at?: string
          dominant_cause?: string
          household_count?: number
          household_ids?: NonNullable<Json>
          id?: string
          not_treated_count?: number
          project_id?: string | null
          recommended_action?: string | null
          refused_count?: number
          status?: string
          survey_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ces_household_visits: {
        Row: {
          commodity: string | null
          coverage_status: string
          created_at: string
          created_by: string
          device_id: string | null
          duplicate_reason: string | null
          eligible_persons: number | null
          evidence_hash: string | null
          gps_accuracy: number | null
          gps_snapshot: Json | null
          hh_number: string
          id: string
          interviewer_name: string | null
          latitude: number
          longitude: number
          notes: string | null
          photo_url: string | null
          segment_id: string | null
          segment_label: string | null
          survey_id: string
          synced_at: string | null
          treated_persons: number | null
          treatment_took_place: boolean | null
          version: number
          visited_at: string
        }
        ComputedFields: never
        Insert: {
          commodity?: string | null
          coverage_status?: string
          created_at?: string
          created_by: string
          device_id?: string | null
          duplicate_reason?: string | null
          eligible_persons?: number | null
          evidence_hash?: string | null
          gps_accuracy?: number | null
          gps_snapshot?: Json | null
          hh_number: string
          id?: string
          interviewer_name?: string | null
          latitude: number
          longitude: number
          notes?: string | null
          photo_url?: string | null
          segment_id?: string | null
          segment_label?: string | null
          survey_id: string
          synced_at?: string | null
          treated_persons?: number | null
          treatment_took_place?: never
          version?: number
          visited_at?: string
        }
        Update: {
          commodity?: string | null
          coverage_status?: string
          created_at?: string
          created_by?: string
          device_id?: string | null
          duplicate_reason?: string | null
          eligible_persons?: number | null
          evidence_hash?: string | null
          gps_accuracy?: number | null
          gps_snapshot?: Json | null
          hh_number?: string
          id?: string
          interviewer_name?: string | null
          latitude?: number
          longitude?: number
          notes?: string | null
          photo_url?: string | null
          segment_id?: string | null
          segment_label?: string | null
          survey_id?: string
          synced_at?: string | null
          treated_persons?: number | null
          treatment_took_place?: never
          version?: number
          visited_at?: string
        }
        Relationships: []
      }
      ces_households: {
        Row: {
          altitude: number | null
          assigned_at: string | null
          assigned_to: string | null
          coverage_status: string
          created_at: string
          created_by: string
          id: string
          intervention_status: string | null
          label: string | null
          latitude: number
          longitude: number
          metadata: Json | null
          notes: string | null
          project_id: string
          roof_footprint: Json | null
          roof_height_m: number | null
          session_id: string
          updated_at: string
          version: number
          visited_at: string | null
          visited_by: string | null
        }
        ComputedFields: never
        Insert: {
          altitude?: number | null
          assigned_at?: string | null
          assigned_to?: string | null
          coverage_status?: string
          created_at?: string
          created_by: string
          id?: string
          intervention_status?: string | null
          label?: string | null
          latitude: number
          longitude: number
          metadata?: Json | null
          notes?: string | null
          project_id: string
          roof_footprint?: Json | null
          roof_height_m?: number | null
          session_id: string
          updated_at?: string
          version?: number
          visited_at?: string | null
          visited_by?: string | null
        }
        Update: {
          altitude?: number | null
          assigned_at?: string | null
          assigned_to?: string | null
          coverage_status?: string
          created_at?: string
          created_by?: string
          id?: string
          intervention_status?: string | null
          label?: string | null
          latitude?: number
          longitude?: number
          metadata?: Json | null
          notes?: string | null
          project_id?: string
          roof_footprint?: Json | null
          roof_height_m?: number | null
          session_id?: string
          updated_at?: string
          version?: number
          visited_at?: string | null
          visited_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ces_households_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "ces_capture_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      ces_keyframes: {
        Row: {
          accuracy: number | null
          altitude: number | null
          captured_at: string
          created_at: string
          heading: number | null
          id: string
          image_path: string | null
          latitude: number
          longitude: number
          session_id: string
          thumbnail_data_url: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          altitude?: number | null
          captured_at?: string
          created_at?: string
          heading?: number | null
          id?: string
          image_path?: string | null
          latitude: number
          longitude: number
          session_id: string
          thumbnail_data_url?: string | null
        }
        Update: {
          accuracy?: number | null
          altitude?: number | null
          captured_at?: string
          created_at?: string
          heading?: number | null
          id?: string
          image_path?: string | null
          latitude?: number
          longitude?: number
          session_id?: string
          thumbnail_data_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ces_keyframes_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "ces_capture_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      ces_mopup_assignments: {
        Row: {
          assigned_team_name: string
          assigned_user_id: string | null
          cluster_id: string | null
          completed_hh_count: number
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          priority: string
          resources: string | null
          status: string
          survey_id: string | null
          target_date: string
          target_hh_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_team_name: string
          assigned_user_id?: string | null
          cluster_id?: string | null
          completed_hh_count?: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          priority?: string
          resources?: string | null
          status?: string
          survey_id?: string | null
          target_date: string
          target_hh_count?: number
          updated_at?: string
        }
        Update: {
          assigned_team_name?: string
          assigned_user_id?: string | null
          cluster_id?: string | null
          completed_hh_count?: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          priority?: string
          resources?: string | null
          status?: string
          survey_id?: string | null
          target_date?: string
          target_hh_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ces_mopup_assignments_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "ces_gap_clusters"
            referencedColumns: ["id"]
          },
        ]
      }
      ces_peer_validation_note_audits: {
        Row: {
          edited_at: string
          edited_by: string
          id: string
          new_notes: string | null
          previous_notes: string | null
          validation_id: string
        }
        ComputedFields: never
        Insert: {
          edited_at?: string
          edited_by: string
          id?: string
          new_notes?: string | null
          previous_notes?: string | null
          validation_id: string
        }
        Update: {
          edited_at?: string
          edited_by?: string
          id?: string
          new_notes?: string | null
          previous_notes?: string | null
          validation_id?: string
        }
        Relationships: []
      }
      ces_peer_validations: {
        Row: {
          agreement_pct: number | null
          created_at: string
          households_agreed: number | null
          households_revisited: number | null
          id: string
          mode: string
          notes: string | null
          survey_id: string
          validator_id: string
          verdict: string
        }
        ComputedFields: never
        Insert: {
          agreement_pct?: number | null
          created_at?: string
          households_agreed?: number | null
          households_revisited?: number | null
          id?: string
          mode: string
          notes?: string | null
          survey_id: string
          validator_id: string
          verdict: string
        }
        Update: {
          agreement_pct?: number | null
          created_at?: string
          households_agreed?: number | null
          households_revisited?: number | null
          id?: string
          mode?: string
          notes?: string | null
          survey_id?: string
          validator_id?: string
          verdict?: string
        }
        Relationships: []
      }
      ces_role_assignments: {
        Row: {
          created_at: string
          granted_by: string
          id: string
          project_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by: string
          id?: string
          project_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          id?: string
          project_id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      ces_segment_resamples: {
        Row: {
          created_at: string
          created_by: string
          id: string
          reason: string
          segment_label: string
          survey_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          reason: string
          segment_label: string
          survey_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          reason?: string
          segment_label?: string
          survey_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ces_segment_resamples_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "ces_surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      ces_segments: {
        Row: {
          centroid_lat: number | null
          centroid_lng: number | null
          color: string | null
          coverage_pct: number | null
          created_at: string
          est_hh: number | null
          hh_treated_in_segment: number | null
          id: string
          is_selected: boolean | null
          label: string
          polygon: NonNullable<Json>
          sampled_hh: number | null
          segment_status: string | null
          survey_id: string
          total_hh_in_segment: number | null
          treated_hh: number | null
          updated_at: string
          version: number
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          centroid_lat?: number | null
          centroid_lng?: number | null
          color?: string | null
          coverage_pct?: number | null
          created_at?: string
          est_hh?: number | null
          hh_treated_in_segment?: number | null
          id?: string
          is_selected?: boolean | null
          label: string
          polygon?: NonNullable<Json>
          sampled_hh?: number | null
          segment_status?: string | null
          survey_id: string
          total_hh_in_segment?: number | null
          treated_hh?: number | null
          updated_at?: string
          version?: number
          weight?: number | null
        }
        Update: {
          centroid_lat?: number | null
          centroid_lng?: number | null
          color?: string | null
          coverage_pct?: number | null
          created_at?: string
          est_hh?: number | null
          hh_treated_in_segment?: number | null
          id?: string
          is_selected?: boolean | null
          label?: string
          polygon?: NonNullable<Json>
          sampled_hh?: number | null
          segment_status?: string | null
          survey_id?: string
          total_hh_in_segment?: number | null
          treated_hh?: number | null
          updated_at?: string
          version?: number
          weight?: number | null
        }
        Relationships: []
      }
      ces_surveys: {
        Row: {
          center_lat: number | null
          center_lng: number | null
          ci_lower_95: number | null
          ci_lower_99: number | null
          ci_upper_95: number | null
          ci_upper_99: number | null
          community_name: string | null
          created_at: string
          created_by: string
          design_effect: number | null
          device_id: string | null
          est_hh_ai: number | null
          est_hh_rooftop_source: string | null
          est_hh_user: number | null
          feature_buildings_count: number | null
          feature_labeled_count: number | null
          feature_named_roads_count: number | null
          feature_roads_count: number | null
          feature_uncertain_count: number | null
          feature_waterways_count: number | null
          flhf_name: string | null
          form_id: string | null
          id: string
          inferred_coverage_pct: number | null
          lga: string | null
          name: string
          outside_microplan: boolean
          outside_microplan_reason: string | null
          perimeter_coords: Json | null
          precision_value: number | null
          project_id: string | null
          segments_count: number | null
          selected_segment_ids: Json | null
          settlement_id: string | null
          settlement_name: string | null
          state: string | null
          status: string
          supervisor_qc_at: string | null
          supervisor_qc_by: string | null
          survey_date: string
          target_sample_n: number | null
          updated_at: string
          version: number
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          center_lat?: number | null
          center_lng?: number | null
          ci_lower_95?: number | null
          ci_lower_99?: number | null
          ci_upper_95?: number | null
          ci_upper_99?: number | null
          community_name?: string | null
          created_at?: string
          created_by: string
          design_effect?: number | null
          device_id?: string | null
          est_hh_ai?: number | null
          est_hh_rooftop_source?: string | null
          est_hh_user?: number | null
          feature_buildings_count?: number | null
          feature_labeled_count?: number | null
          feature_named_roads_count?: number | null
          feature_roads_count?: number | null
          feature_uncertain_count?: number | null
          feature_waterways_count?: number | null
          flhf_name?: string | null
          form_id?: string | null
          id?: string
          inferred_coverage_pct?: number | null
          lga?: string | null
          name: string
          outside_microplan?: boolean
          outside_microplan_reason?: string | null
          perimeter_coords?: Json | null
          precision_value?: number | null
          project_id?: string | null
          segments_count?: number | null
          selected_segment_ids?: Json | null
          settlement_id?: string | null
          settlement_name?: string | null
          state?: string | null
          status?: string
          supervisor_qc_at?: string | null
          supervisor_qc_by?: string | null
          survey_date?: string
          target_sample_n?: number | null
          updated_at?: string
          version?: number
          ward?: string | null
        }
        Update: {
          center_lat?: number | null
          center_lng?: number | null
          ci_lower_95?: number | null
          ci_lower_99?: number | null
          ci_upper_95?: number | null
          ci_upper_99?: number | null
          community_name?: string | null
          created_at?: string
          created_by?: string
          design_effect?: number | null
          device_id?: string | null
          est_hh_ai?: number | null
          est_hh_rooftop_source?: string | null
          est_hh_user?: number | null
          feature_buildings_count?: number | null
          feature_labeled_count?: number | null
          feature_named_roads_count?: number | null
          feature_roads_count?: number | null
          feature_uncertain_count?: number | null
          feature_waterways_count?: number | null
          flhf_name?: string | null
          form_id?: string | null
          id?: string
          inferred_coverage_pct?: number | null
          lga?: string | null
          name?: string
          outside_microplan?: boolean
          outside_microplan_reason?: string | null
          perimeter_coords?: Json | null
          precision_value?: number | null
          project_id?: string | null
          segments_count?: number | null
          selected_segment_ids?: Json | null
          settlement_id?: string | null
          settlement_name?: string | null
          state?: string | null
          status?: string
          supervisor_qc_at?: string | null
          supervisor_qc_by?: string | null
          survey_date?: string
          target_sample_n?: number | null
          updated_at?: string
          version?: number
          ward?: string | null
        }
        Relationships: []
      }
      ces_witness_logs: {
        Row: {
          created_at: string
          household_id: string | null
          id: string
          survey_id: string | null
          witness_device_hash: string
          witness_lat: number | null
          witness_long: number | null
          witness_timestamp: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          household_id?: string | null
          id?: string
          survey_id?: string | null
          witness_device_hash: string
          witness_lat?: number | null
          witness_long?: number | null
          witness_timestamp?: string
        }
        Update: {
          created_at?: string
          household_id?: string | null
          id?: string
          survey_id?: string | null
          witness_device_hash?: string
          witness_lat?: number | null
          witness_long?: number | null
          witness_timestamp?: string
        }
        Relationships: []
      }
      chat_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id?: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      chat_event_rsvps: {
        Row: {
          created_at: string
          id: string
          message_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_event_rsvps_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_group_members: {
        Row: {
          added_by: string
          chat_group_id: string
          id: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by: string
          chat_group_id: string
          id?: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          added_by?: string
          chat_group_id?: string
          id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_group_members_chat_group_id_fkey"
            columns: ["chat_group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_groups: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          form_id: string | null
          icon_url: string | null
          id: string
          is_default: boolean
          is_protected: boolean
          name: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          form_id?: string | null
          icon_url?: string | null
          id?: string
          is_default?: boolean
          is_protected?: boolean
          name: string
          project_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          form_id?: string | null
          icon_url?: string | null
          id?: string
          is_default?: boolean
          is_protected?: boolean
          name?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_groups_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_groups_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          attachment_name: string | null
          attachment_type: string | null
          attachment_url: string | null
          chat_group_id: string
          content: string
          created_at: string
          id: string
          is_deleted: boolean
          is_edited: boolean
          is_forwarded: boolean
          is_pinned: boolean
          mentions: string[] | null
          message_type: string
          reply_to_id: string | null
          sender_id: string
          transcription: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          chat_group_id: string
          content: string
          created_at?: string
          id?: string
          is_deleted?: boolean
          is_edited?: boolean
          is_forwarded?: boolean
          is_pinned?: boolean
          mentions?: string[] | null
          message_type?: string
          reply_to_id?: string | null
          sender_id: string
          transcription?: string | null
          updated_at?: string
        }
        Update: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          chat_group_id?: string
          content?: string
          created_at?: string
          id?: string
          is_deleted?: boolean
          is_edited?: boolean
          is_forwarded?: boolean
          is_pinned?: boolean
          mentions?: string[] | null
          message_type?: string
          reply_to_id?: string | null
          sender_id?: string
          transcription?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_chat_group_id_fkey"
            columns: ["chat_group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_poll_votes: {
        Row: {
          created_at: string
          id: string
          message_id: string
          option_index: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          option_index: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          option_index?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_poll_votes_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reports: {
        Row: {
          created_at: string
          id: string
          message_id: string
          reason: string
          reporter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          reason: string
          reporter_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          reason?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_starred_messages: {
        Row: {
          created_at: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_starred_messages_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_dashboard_feeds: {
        Row: {
          api_token: string
          created_at: string
          created_by: string | null
          form_uid: string
          has_api_token: boolean | null
          id: string
          is_active: boolean
          name: string
          server_url: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_token: string
          created_at?: string
          created_by?: string | null
          form_uid: string
          has_api_token?: never
          id?: string
          is_active?: boolean
          name: string
          server_url?: string
          updated_at?: string
        }
        Update: {
          api_token?: string
          created_at?: string
          created_by?: string | null
          form_uid?: string
          has_api_token?: never
          id?: string
          is_active?: boolean
          name?: string
          server_url?: string
          updated_at?: string
        }
        Relationships: []
      }
      checklist_feed_audit: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          feed_id: string | null
          feed_name: string | null
          form_uid: string | null
          id: string
          new_scope_states: string[] | null
          page_id: string | null
          previous_scope_states: string[] | null
          target_email: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          feed_id?: string | null
          feed_name?: string | null
          form_uid?: string | null
          id?: string
          new_scope_states?: string[] | null
          page_id?: string | null
          previous_scope_states?: string[] | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          feed_id?: string | null
          feed_name?: string | null
          form_uid?: string | null
          id?: string
          new_scope_states?: string[] | null
          page_id?: string | null
          previous_scope_states?: string[] | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      client_error_logs: {
        Row: {
          component: string
          component_stack: string | null
          created_at: string
          id: string
          message: string
          metadata: NonNullable<Json>
          route: string | null
          stack: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          component: string
          component_stack?: string | null
          created_at?: string
          id?: string
          message: string
          metadata?: NonNullable<Json>
          route?: string | null
          stack?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          component?: string
          component_stack?: string | null
          created_at?: string
          id?: string
          message?: string
          metadata?: NonNullable<Json>
          route?: string | null
          stack?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      community_wash_sources: {
        Row: {
          created_at: string
          created_by: string
          functional_status: string
          id: string
          is_improved: boolean
          latitude: number | null
          lga: string | null
          longitude: number | null
          name: string
          notes: string | null
          project_id: string
          sanitation_type: string | null
          source_type: string
          state: string | null
          updated_at: string
          village: string | null
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          functional_status?: string
          id?: string
          is_improved?: boolean
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          name: string
          notes?: string | null
          project_id: string
          sanitation_type?: string | null
          source_type?: string
          state?: string | null
          updated_at?: string
          village?: string | null
          ward?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          functional_status?: string
          id?: string
          is_improved?: boolean
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          name?: string
          notes?: string | null
          project_id?: string
          sanitation_type?: string | null
          source_type?: string
          state?: string | null
          updated_at?: string
          village?: string | null
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_wash_sources_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_banks: {
        Row: {
          code: string | null
          created_at: string
          created_by: string | null
          id: string
          label: string
          value: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          value: string
        }
        Update: {
          code?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          value?: string
        }
        Relationships: []
      }
      custom_dashboards: {
        Row: {
          created_at: string
          created_by: string
          default_data_source_id: string | null
          description: string | null
          form_id: string | null
          id: string
          is_published: boolean
          layout: NonNullable<Json>
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          default_data_source_id?: string | null
          description?: string | null
          form_id?: string | null
          id?: string
          is_published?: boolean
          layout?: NonNullable<Json>
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          default_data_source_id?: string | null
          description?: string | null
          form_id?: string | null
          id?: string
          is_published?: boolean
          layout?: NonNullable<Json>
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_dashboards_default_data_source_id_fkey"
            columns: ["default_data_source_id"]
            isOneToOne: false
            referencedRelation: "dashboard_data_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_dashboards_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_access: {
        Row: {
          created_at: string
          dashboard_id: string
          granted_by: string | null
          id: string
          project_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dashboard_id: string
          granted_by?: string | null
          id?: string
          project_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          dashboard_id?: string
          granted_by?: string | null
          id?: string
          project_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      dashboard_data_sources: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          name: string
          schema: NonNullable<Json>
          source_kind: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          schema?: NonNullable<Json>
          source_kind: string
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          schema?: NonNullable<Json>
          source_kind?: string
          updated_at?: string
        }
        Relationships: []
      }
      dashboard_share_otps: {
        Row: {
          attempts: number
          code_hash: string
          consumed: boolean
          created_at: string
          email: string
          expires_at: string
          id: string
          share_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          consumed?: boolean
          created_at?: string
          email: string
          expires_at: string
          id?: string
          share_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed?: boolean
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          share_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_share_otps_share_id_fkey"
            columns: ["share_id"]
            isOneToOne: false
            referencedRelation: "dashboard_shares"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_shares: {
        Row: {
          access_type: string
          allowed_emails: string[]
          allowed_roles: string[]
          created_at: string
          created_by: string
          dashboard_id: string
          expires_at: string | null
          form_id: string | null
          form_name: string | null
          form_snapshot: Json | null
          id: string
          is_active: boolean
          label: string | null
          project_id: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_type?: string
          allowed_emails?: string[]
          allowed_roles?: string[]
          created_at?: string
          created_by: string
          dashboard_id: string
          expires_at?: string | null
          form_id?: string | null
          form_name?: string | null
          form_snapshot?: Json | null
          id?: string
          is_active?: boolean
          label?: string | null
          project_id?: string | null
          token: string
          updated_at?: string
        }
        Update: {
          access_type?: string
          allowed_emails?: string[]
          allowed_roles?: string[]
          created_at?: string
          created_by?: string
          dashboard_id?: string
          expires_at?: string | null
          form_id?: string | null
          form_name?: string | null
          form_snapshot?: Json | null
          id?: string
          is_active?: boolean
          label?: string | null
          project_id?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      dashboard_widgets: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          dashboard_id: string
          data_source_id: string | null
          id: string
          position: NonNullable<Json>
          title: string
          updated_at: string
          widget_type: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          dashboard_id: string
          data_source_id?: string | null
          id?: string
          position?: NonNullable<Json>
          title: string
          updated_at?: string
          widget_type: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          dashboard_id?: string
          data_source_id?: string | null
          id?: string
          position?: NonNullable<Json>
          title?: string
          updated_at?: string
          widget_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_widgets_dashboard_id_fkey"
            columns: ["dashboard_id"]
            isOneToOne: false
            referencedRelation: "custom_dashboards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dashboard_widgets_data_source_id_fkey"
            columns: ["data_source_id"]
            isOneToOne: false
            referencedRelation: "dashboard_data_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      data_quality_indicators: {
        Row: {
          accuracy_score: number | null
          anomaly_count: number | null
          avg_completion_time_seconds: number | null
          checked_by: string | null
          complete_submissions: number | null
          completeness_score: number | null
          consistency_score: number | null
          created_at: string
          duplicate_count: number | null
          form_id: string
          geofence_violations: number | null
          id: string
          incomplete_submissions: number | null
          last_checked_at: string | null
          overall_score: number | null
          project_id: string
          rapid_fire_count: number | null
          timeliness_score: number | null
          total_submissions: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accuracy_score?: number | null
          anomaly_count?: number | null
          avg_completion_time_seconds?: number | null
          checked_by?: string | null
          complete_submissions?: number | null
          completeness_score?: number | null
          consistency_score?: number | null
          created_at?: string
          duplicate_count?: number | null
          form_id: string
          geofence_violations?: number | null
          id?: string
          incomplete_submissions?: number | null
          last_checked_at?: string | null
          overall_score?: number | null
          project_id: string
          rapid_fire_count?: number | null
          timeliness_score?: number | null
          total_submissions?: number | null
          updated_at?: string
        }
        Update: {
          accuracy_score?: number | null
          anomaly_count?: number | null
          avg_completion_time_seconds?: number | null
          checked_by?: string | null
          complete_submissions?: number | null
          completeness_score?: number | null
          consistency_score?: number | null
          created_at?: string
          duplicate_count?: number | null
          form_id?: string
          geofence_violations?: number | null
          id?: string
          incomplete_submissions?: number | null
          last_checked_at?: string | null
          overall_score?: number | null
          project_id?: string
          rapid_fire_count?: number | null
          timeliness_score?: number | null
          total_submissions?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_quality_indicators_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_quality_indicators_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      data_quality_issues: {
        Row: {
          created_at: string
          description: string
          detected_at: string
          field_name: string | null
          form_id: string
          id: string
          issue_type: string
          project_id: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          status: string
          submission_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          detected_at?: string
          field_name?: string | null
          form_id: string
          id?: string
          issue_type: string
          project_id: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          status?: string
          submission_id?: string | null
          title: string
        }
        Update: {
          created_at?: string
          description?: string
          detected_at?: string
          field_name?: string | null
          form_id?: string
          id?: string
          issue_type?: string
          project_id?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          status?: string
          submission_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_quality_issues_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_quality_issues_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_quality_issues_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_quality_issues_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "v_form_submissions_enriched"
            referencedColumns: ["id"]
          },
        ]
      }
      deleted_account_emails: {
        Row: {
          created_at: string
          deleted_by: string | null
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_by?: string | null
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          deleted_by?: string | null
          email?: string
          id?: string
        }
        Relationships: []
      }
      device_sessions: {
        Row: {
          browser: string | null
          created_at: string
          device_description: string
          device_type: string
          first_seen_at: string
          id: string
          ip_address: string | null
          is_active: boolean
          last_seen_at: string
          os: string | null
          revoked_at: string | null
          revoked_by: string | null
          screen_resolution: string | null
          session_id: string | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          created_at?: string
          device_description?: string
          device_type?: string
          first_seen_at?: string
          id?: string
          ip_address?: string | null
          is_active?: boolean
          last_seen_at?: string
          os?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          screen_resolution?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          browser?: string | null
          created_at?: string
          device_description?: string
          device_type?: string
          first_seen_at?: string
          id?: string
          ip_address?: string | null
          is_active?: boolean
          last_seen_at?: string
          os?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          screen_resolution?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      donor_viewers: {
        Row: {
          active: boolean
          created_at: string
          granted_by: string | null
          id: string
          label: string | null
          organization: string | null
          project_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          label?: string | null
          organization?: string | null
          project_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          label?: string | null
          organization?: string | null
          project_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "donor_viewers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      eye_daily_patients: {
        Row: {
          age_band: string | null
          collector_label: string | null
          created_at: string
          created_by: string | null
          device_id: string | null
          disability_domains: string[]
          facility_id: string | null
          facility_name: string
          has_disability: boolean
          id: string
          lga: string | null
          patient_label: string
          project_id: string
          report_date: string
          report_id: string | null
          sex: string | null
          state: string | null
          updated_at: string
          wg_ss: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          age_band?: string | null
          collector_label?: string | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          disability_domains?: string[]
          facility_id?: string | null
          facility_name: string
          has_disability?: boolean
          id?: string
          lga?: string | null
          patient_label: string
          project_id: string
          report_date: string
          report_id?: string | null
          sex?: string | null
          state?: string | null
          updated_at?: string
          wg_ss?: NonNullable<Json>
        }
        Update: {
          age_band?: string | null
          collector_label?: string | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          disability_domains?: string[]
          facility_id?: string | null
          facility_name?: string
          has_disability?: boolean
          id?: string
          lga?: string | null
          patient_label?: string
          project_id?: string
          report_date?: string
          report_id?: string | null
          sex?: string | null
          state?: string | null
          updated_at?: string
          wg_ss?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "eye_daily_patients_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eye_daily_patients_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eye_daily_patients_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "eye_daily_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      eye_daily_reports: {
        Row: {
          attachments: NonNullable<Json>
          collector_label: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          csom: Json | null
          device_id: string | null
          facility_id: string | null
          facility_name: string
          gps: Json | null
          id: string
          lga: string | null
          notes: string | null
          prepared_by: string | null
          project_id: string
          report_date: string
          state: string | null
          summary: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          collector_label?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          csom?: Json | null
          device_id?: string | null
          facility_id?: string | null
          facility_name: string
          gps?: Json | null
          id?: string
          lga?: string | null
          notes?: string | null
          prepared_by?: string | null
          project_id: string
          report_date: string
          state?: string | null
          summary?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          collector_label?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          csom?: Json | null
          device_id?: string | null
          facility_id?: string | null
          facility_name?: string
          gps?: Json | null
          id?: string
          lga?: string | null
          notes?: string | null
          prepared_by?: string | null
          project_id?: string
          report_date?: string
          state?: string | null
          summary?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "eye_daily_reports_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eye_daily_reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      eye_deleted_screenings: {
        Row: {
          deleted_at: string
          id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          id: string
          project_id: string
        }
        Update: {
          deleted_at?: string
          id?: string
          project_id?: string
        }
        Relationships: []
      }
      eye_report_access: {
        Row: {
          can_report: boolean
          can_view_dashboard: boolean
          created_at: string
          granted_by: string | null
          id: string
          project_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_report?: boolean
          can_view_dashboard?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          project_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          can_report?: boolean
          can_view_dashboard?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          project_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "eye_report_access_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      eye_report_projects: {
        Row: {
          added_by: string | null
          created_at: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          project_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "eye_report_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      eye_visual_trajectories: {
        Row: {
          baseline: number
          created_at: string
          created_by: string
          day180: number | null
          day30: number | null
          day90: number | null
          episode_key: string
          facility_name: string
          id: string
          lga: string
          project_id: string
          source: string
          surgery_date: string
          tracker_evidence: Json | null
        }
        ComputedFields: never
        Insert: {
          baseline: number
          created_at?: string
          created_by: string
          day180?: number | null
          day30?: number | null
          day90?: number | null
          episode_key: string
          facility_name: string
          id?: string
          lga: string
          project_id: string
          source?: string
          surgery_date: string
          tracker_evidence?: Json | null
        }
        Update: {
          baseline?: number
          created_at?: string
          created_by?: string
          day180?: number | null
          day30?: number | null
          day90?: number | null
          episode_key?: string
          facility_name?: string
          id?: string
          lga?: string
          project_id?: string
          source?: string
          surgery_date?: string
          tracker_evidence?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "eye_visual_trajectories_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      eye_who_deleted_surveys: {
        Row: {
          deleted_at: string
          id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          id: string
          project_id: string
        }
        Update: {
          deleted_at?: string
          id?: string
          project_id?: string
        }
        Relationships: []
      }
      eye_who_surveys: {
        Row: {
          baseline: number
          baseline_date: string
          baseline_denominator: number | null
          baseline_numerator: number
          created_at: string
          created_by: string
          date: string
          denominator: number | null
          id: string
          indicator: string
          lga: string
          methodology: string
          numerator: number
          project_id: string
          representative: boolean
          source: string
          state: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          baseline: number
          baseline_date: string
          baseline_denominator?: number | null
          baseline_numerator: number
          created_at?: string
          created_by?: string
          date: string
          denominator?: number | null
          id?: string
          indicator: string
          lga: string
          methodology: string
          numerator: number
          project_id: string
          representative: boolean
          source: string
          state: string
          updated_at?: string
          value: number
        }
        Update: {
          baseline?: number
          baseline_date?: string
          baseline_denominator?: number | null
          baseline_numerator?: number
          created_at?: string
          created_by?: string
          date?: string
          denominator?: number | null
          id?: string
          indicator?: string
          lga?: string
          methodology?: string
          numerator?: number
          project_id?: string
          representative?: boolean
          source?: string
          state?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "eye_who_surveys_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      facility_commodity_stock: {
        Row: {
          category: string
          commodity_code: string
          commodity_name: string
          created_at: string
          expiry_date: string | null
          external_facility_code: string | null
          facility_id: string | null
          id: string
          last_synced_at: string | null
          project_id: string
          quantity_on_hand: number
          reorder_level: number | null
          source: string
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          commodity_code: string
          commodity_name: string
          created_at?: string
          expiry_date?: string | null
          external_facility_code?: string | null
          facility_id?: string | null
          id?: string
          last_synced_at?: string | null
          project_id: string
          quantity_on_hand?: number
          reorder_level?: number | null
          source?: string
          unit?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          commodity_code?: string
          commodity_name?: string
          created_at?: string
          expiry_date?: string | null
          external_facility_code?: string | null
          facility_id?: string | null
          id?: string
          last_synced_at?: string | null
          project_id?: string
          quantity_on_hand?: number
          reorder_level?: number | null
          source?: string
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "facility_commodity_stock_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      facility_focal_persons: {
        Row: {
          access_level: string
          created_at: string
          created_by: string | null
          facility_id: string
          id: string
          is_active: boolean
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          created_at?: string
          created_by?: string | null
          facility_id: string
          id?: string
          is_active?: boolean
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_level?: string
          created_at?: string
          created_by?: string | null
          facility_id?: string
          id?: string
          is_active?: boolean
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "facility_focal_persons_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      facility_visits: {
        Row: {
          created_at: string
          duration_minutes: number | null
          facility_id: string
          id: string
          notes: string | null
          outcome: string
          project_id: string
          recorded_by: string | null
          updated_at: string
          visit_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes?: number | null
          facility_id: string
          id?: string
          notes?: string | null
          outcome?: string
          project_id: string
          recorded_by?: string | null
          updated_at?: string
          visit_date: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number | null
          facility_id?: string
          id?: string
          notes?: string | null
          outcome?: string
          project_id?: string
          recorded_by?: string | null
          updated_at?: string
          visit_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "facility_visits_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facility_visits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          admin_response: string | null
          category: string
          created_at: string
          id: string
          message: string
          rating: number | null
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_response?: string | null
          category?: string
          created_at?: string
          id?: string
          message: string
          rating?: number | null
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_response?: string | null
          category?: string
          created_at?: string
          id?: string
          message?: string
          rating?: number | null
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      feedback_viewers: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          project_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_viewers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_viewers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      field_activity: {
        Row: {
          created_at: string
          ended_at: string | null
          form_id: string
          id: string
          location: Json | null
          started_at: string
          user_id: string
          within_geofence: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          form_id: string
          id?: string
          location?: Json | null
          started_at?: string
          user_id: string
          within_geofence?: boolean | null
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          form_id?: string
          id?: string
          location?: Json | null
          started_at?: string
          user_id?: string
          within_geofence?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "field_activity_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_reminders: {
        Row: {
          beneficiary_id: string
          created_at: string
          id: string
          overdue_sent: boolean
          project_id: string
          reminder_1d_sent: boolean
          reminder_2d_sent: boolean
          reminder_day_sent: boolean
          scheduled_date: string
          sms_overdue_sent: boolean
          sms_reminder_1d_sent: boolean
          sms_reminder_2d_sent: boolean
          sms_reminder_day_sent: boolean
        }
        ComputedFields: never
        Insert: {
          beneficiary_id: string
          created_at?: string
          id?: string
          overdue_sent?: boolean
          project_id: string
          reminder_1d_sent?: boolean
          reminder_2d_sent?: boolean
          reminder_day_sent?: boolean
          scheduled_date: string
          sms_overdue_sent?: boolean
          sms_reminder_1d_sent?: boolean
          sms_reminder_2d_sent?: boolean
          sms_reminder_day_sent?: boolean
        }
        Update: {
          beneficiary_id?: string
          created_at?: string
          id?: string
          overdue_sent?: boolean
          project_id?: string
          reminder_1d_sent?: boolean
          reminder_2d_sent?: boolean
          reminder_day_sent?: boolean
          scheduled_date?: string
          sms_overdue_sent?: boolean
          sms_reminder_1d_sent?: boolean
          sms_reminder_2d_sent?: boolean
          sms_reminder_day_sent?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "followup_reminders_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
        ]
      }
      form_bulk_permissions: {
        Row: {
          can_export: boolean
          can_import: boolean
          created_at: string
          granted_by: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_export?: boolean
          can_import?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          user_id: string
        }
        Update: {
          can_export?: boolean
          can_import?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      form_daily_targets: {
        Row: {
          created_at: string
          daily_target: number
          form_id: string
          id: string
          is_active: boolean
          set_by: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          daily_target?: number
          form_id: string
          id?: string
          is_active?: boolean
          set_by: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          daily_target?: number
          form_id?: string
          id?: string
          is_active?: boolean
          set_by?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_daily_targets_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      form_project_grants: {
        Row: {
          created_at: string
          expires_at: string | null
          form_id: string
          granted_by: string | null
          id: string
          project_id: string
          starts_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          form_id: string
          granted_by?: string | null
          id?: string
          project_id: string
          starts_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          form_id?: string
          granted_by?: string | null
          id?: string
          project_id?: string
          starts_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "form_project_grants_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submission_daily_digests: {
        Row: {
          created_at: string
          digest_date: string
          error: string | null
          owner_id: string
          recipient: string | null
          status: string
          submission_count: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          digest_date: string
          error?: string | null
          owner_id: string
          recipient?: string | null
          status?: string
          submission_count?: number | null
        }
        Update: {
          created_at?: string
          digest_date?: string
          error?: string | null
          owner_id?: string
          recipient?: string | null
          status?: string
          submission_count?: number | null
        }
        Relationships: []
      }
      form_submission_email_alerts: {
        Row: {
          created_at: string
          error: string | null
          recipient: string | null
          status: string
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          recipient?: string | null
          status?: string
          submission_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          recipient?: string | null
          status?: string
          submission_id?: string
        }
        Relationships: []
      }
      form_submissions: {
        Row: {
          client_submitted_at: string | null
          collector_label: string | null
          created_at: string
          data: NonNullable<Json>
          device_id: string | null
          form_id: string
          id: string
          location: Json | null
          status: string
          submission_type: string
          submission_uuid: string | null
          submitted_at: string | null
          synced_at: string | null
          updated_at: string
          user_id: string
          version: number
          within_geofence: boolean | null
        }
        ComputedFields: never
        Insert: {
          client_submitted_at?: string | null
          collector_label?: string | null
          created_at?: string
          data?: NonNullable<Json>
          device_id?: string | null
          form_id: string
          id?: string
          location?: Json | null
          status?: string
          submission_type?: string
          submission_uuid?: string | null
          submitted_at?: string | null
          synced_at?: string | null
          updated_at?: string
          user_id: string
          version?: number
          within_geofence?: boolean | null
        }
        Update: {
          client_submitted_at?: string | null
          collector_label?: string | null
          created_at?: string
          data?: NonNullable<Json>
          device_id?: string | null
          form_id?: string
          id?: string
          location?: Json | null
          status?: string
          submission_type?: string
          submission_uuid?: string | null
          submitted_at?: string | null
          synced_at?: string | null
          updated_at?: string
          user_id?: string
          version?: number
          within_geofence?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      form_templates: {
        Row: {
          category: string
          created_at: string
          created_by: string
          description: string | null
          id: string
          is_published: boolean
          name: string
          questions: NonNullable<Json>
          settings: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          is_published?: boolean
          name: string
          questions?: NonNullable<Json>
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          is_published?: boolean
          name?: string
          questions?: NonNullable<Json>
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      form_tracking_events: {
        Row: {
          created_at: string
          event_data: NonNullable<Json>
          event_type: string
          form_id: string
          id: string
          submission_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_data?: NonNullable<Json>
          event_type: string
          form_id: string
          id?: string
          submission_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          event_data?: NonNullable<Json>
          event_type?: string
          form_id?: string
          id?: string
          submission_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_tracking_events_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_tracking_events_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_tracking_events_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "v_form_submissions_enriched"
            referencedColumns: ["id"]
          },
        ]
      }
      forms: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          geofence: Json | null
          id: string
          last_used_at: string | null
          looker_dashboard_url: string | null
          name: string
          project_id: string
          questions: NonNullable<Json>
          settings: NonNullable<Json>
          status: string
          template_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          geofence?: Json | null
          id?: string
          last_used_at?: string | null
          looker_dashboard_url?: string | null
          name: string
          project_id: string
          questions?: NonNullable<Json>
          settings?: NonNullable<Json>
          status?: string
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          geofence?: Json | null
          id?: string
          last_used_at?: string | null
          looker_dashboard_url?: string | null
          name?: string
          project_id?: string
          questions?: NonNullable<Json>
          settings?: NonNullable<Json>
          status?: string
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "forms_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forms_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "form_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_likes: {
        Row: {
          created_at: string
          id: string
          post_id: string | null
          reply_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id?: string | null
          reply_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string | null
          reply_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_likes_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: false
            referencedRelation: "forum_replies"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_posts: {
        Row: {
          category: string
          content: string
          created_at: string
          id: string
          is_pinned: boolean
          likes_count: number
          replies_count: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          content: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          likes_count?: number
          replies_count?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          content?: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          likes_count?: number
          replies_count?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      forum_replies: {
        Row: {
          content: string
          created_at: string
          id: string
          likes_count: number
          post_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          likes_count?: number
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          likes_count?: number
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      geofence_alert_access: {
        Row: {
          created_at: string
          granted_by: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      gps_verification_history: {
        Row: {
          community: string
          created_at: string
          display_name: string | null
          id: string
          lat: number
          lga: string | null
          lng: number
          loc_key: string
          matched_name: string | null
          reason: string | null
          recorded_by: string | null
          score: number
          state: string | null
          status: string
          submission_id: string | null
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          community?: string
          created_at?: string
          display_name?: string | null
          id?: string
          lat: number
          lga?: string | null
          lng: number
          loc_key: string
          matched_name?: string | null
          reason?: string | null
          recorded_by?: string | null
          score?: number
          state?: string | null
          status: string
          submission_id?: string | null
          ward?: string | null
        }
        Update: {
          community?: string
          created_at?: string
          display_name?: string | null
          id?: string
          lat?: number
          lga?: string | null
          lng?: number
          loc_key?: string
          matched_name?: string | null
          reason?: string | null
          recorded_by?: string | null
          score?: number
          state?: string | null
          status?: string
          submission_id?: string | null
          ward?: string | null
        }
        Relationships: []
      }
      gps_verification_overrides: {
        Row: {
          community: string | null
          corrected_name: string | null
          created_at: string
          decision: string
          id: string
          lat: number | null
          lng: number | null
          loc_key: string
          note: string | null
          reviewed_at: string
          reviewed_by: string | null
          submission_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          community?: string | null
          corrected_name?: string | null
          created_at?: string
          decision: string
          id?: string
          lat?: number | null
          lng?: number | null
          loc_key: string
          note?: string | null
          reviewed_at?: string
          reviewed_by?: string | null
          submission_id?: string | null
          updated_at?: string
        }
        Update: {
          community?: string | null
          corrected_name?: string | null
          created_at?: string
          decision?: string
          id?: string
          lat?: number | null
          lng?: number | null
          loc_key?: string
          note?: string | null
          reviewed_at?: string
          reviewed_by?: string | null
          submission_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      health_exchange_connections: {
        Row: {
          agency_id: string | null
          auth_type: string
          auto_push_day: number
          auto_push_dry_run: boolean
          auto_push_enabled: boolean
          base_url: string
          created_at: string
          created_by: string | null
          dataflow_id: string | null
          dataflow_version: string | null
          dataset_id: string | null
          default_dimensions: NonNullable<Json>
          default_period_type: string
          dsd_id: string | null
          exchange_format: string
          id: string
          is_active: boolean
          kind: string
          last_auto_period: string | null
          last_status: string | null
          last_sync_at: string | null
          lmis_program_id: string | null
          name: string
          org_unit_id: string | null
          programme_area: string | null
          project_id: string
          scope: string
          token_url: string | null
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          agency_id?: string | null
          auth_type?: string
          auto_push_day?: number
          auto_push_dry_run?: boolean
          auto_push_enabled?: boolean
          base_url: string
          created_at?: string
          created_by?: string | null
          dataflow_id?: string | null
          dataflow_version?: string | null
          dataset_id?: string | null
          default_dimensions?: NonNullable<Json>
          default_period_type?: string
          dsd_id?: string | null
          exchange_format?: string
          id?: string
          is_active?: boolean
          kind: string
          last_auto_period?: string | null
          last_status?: string | null
          last_sync_at?: string | null
          lmis_program_id?: string | null
          name: string
          org_unit_id?: string | null
          programme_area?: string | null
          project_id: string
          scope?: string
          token_url?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          agency_id?: string | null
          auth_type?: string
          auto_push_day?: number
          auto_push_dry_run?: boolean
          auto_push_enabled?: boolean
          base_url?: string
          created_at?: string
          created_by?: string | null
          dataflow_id?: string | null
          dataflow_version?: string | null
          dataset_id?: string | null
          default_dimensions?: NonNullable<Json>
          default_period_type?: string
          dsd_id?: string | null
          exchange_format?: string
          id?: string
          is_active?: boolean
          kind?: string
          last_auto_period?: string | null
          last_status?: string | null
          last_sync_at?: string | null
          lmis_program_id?: string | null
          name?: string
          org_unit_id?: string | null
          programme_area?: string | null
          project_id?: string
          scope?: string
          token_url?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      health_exchange_credentials: {
        Row: {
          connection_id: string
          secret: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          secret: string
          updated_at?: string
        }
        Update: {
          connection_id?: string
          secret?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_exchange_credentials_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "health_exchange_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      health_exchange_mappings: {
        Row: {
          category_option_combo: string | null
          connection_id: string
          created_at: string
          dimensions: NonNullable<Json>
          id: string
          indicator_key: string
          indicator_label: string | null
          remote_id: string
          remote_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_option_combo?: string | null
          connection_id: string
          created_at?: string
          dimensions?: NonNullable<Json>
          id?: string
          indicator_key: string
          indicator_label?: string | null
          remote_id: string
          remote_name?: string | null
          updated_at?: string
        }
        Update: {
          category_option_combo?: string | null
          connection_id?: string
          created_at?: string
          dimensions?: NonNullable<Json>
          id?: string
          indicator_key?: string
          indicator_label?: string | null
          remote_id?: string
          remote_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_exchange_mappings_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "health_exchange_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      health_exchange_sync_logs: {
        Row: {
          action: string
          actor_id: string | null
          connection_id: string | null
          created_at: string
          direction: string
          id: string
          message: string | null
          payload: Json | null
          project_id: string
          record_count: number
          status: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          connection_id?: string | null
          created_at?: string
          direction: string
          id?: string
          message?: string | null
          payload?: Json | null
          project_id: string
          record_count?: number
          status: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          connection_id?: string | null
          created_at?: string
          direction?: string
          id?: string
          message?: string | null
          payload?: Json | null
          project_id?: string
          record_count?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_exchange_sync_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "health_exchange_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      health_facilities: {
        Row: {
          address: string | null
          code: string | null
          contact_person: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          facility_type: Database["public"]["Enums"]["facility_type"]
          id: string
          is_active: boolean
          latitude: number | null
          lga: string | null
          logo_url: string | null
          longitude: number | null
          name: string
          project_id: string | null
          state: string | null
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          code?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          facility_type?: Database["public"]["Enums"]["facility_type"]
          id?: string
          is_active?: boolean
          latitude?: number | null
          lga?: string | null
          logo_url?: string | null
          longitude?: number | null
          name: string
          project_id?: string | null
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Update: {
          address?: string | null
          code?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          facility_type?: Database["public"]["Enums"]["facility_type"]
          id?: string
          is_active?: boolean
          latitude?: number | null
          lga?: string | null
          logo_url?: string | null
          longitude?: number | null
          name?: string
          project_id?: string | null
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Relationships: []
      }
      household_coverage_surveys: {
        Row: {
          checklist_submission_id: string | null
          community_name: string | null
          completed_households: number
          created_at: string
          flhf_name: string | null
          form_id: string | null
          gps: Json | null
          households: NonNullable<Json>
          id: string
          lga: string | null
          metadata: NonNullable<Json>
          project_id: string | null
          settlement_name: string | null
          shortfall_reason: string | null
          state: string | null
          target_households: number
          updated_at: string
          user_id: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          checklist_submission_id?: string | null
          community_name?: string | null
          completed_households?: number
          created_at?: string
          flhf_name?: string | null
          form_id?: string | null
          gps?: Json | null
          households?: NonNullable<Json>
          id?: string
          lga?: string | null
          metadata?: NonNullable<Json>
          project_id?: string | null
          settlement_name?: string | null
          shortfall_reason?: string | null
          state?: string | null
          target_households?: number
          updated_at?: string
          user_id: string
          ward?: string | null
        }
        Update: {
          checklist_submission_id?: string | null
          community_name?: string | null
          completed_households?: number
          created_at?: string
          flhf_name?: string | null
          form_id?: string | null
          gps?: Json | null
          households?: NonNullable<Json>
          id?: string
          lga?: string | null
          metadata?: NonNullable<Json>
          project_id?: string | null
          settlement_name?: string | null
          shortfall_reason?: string | null
          state?: string | null
          target_households?: number
          updated_at?: string
          user_id?: string
          ward?: string | null
        }
        Relationships: []
      }
      household_mda_rounds: {
        Row: {
          community: string | null
          created_at: string
          created_by: string
          directly_observed: boolean
          disease: string
          distributor_name: string | null
          drug: string | null
          drug_batch: string | null
          drug_expiry: string | null
          facility_id: string | null
          household_id: string
          id: string
          module_id: string | null
          notes: string | null
          persons_absent: number
          persons_eligible: number
          persons_refused: number
          persons_treated: number
          project_id: string
          revisit_done: boolean
          round_date: string
          round_name: string
          round_type: string
          supervisor_name: string | null
          unregistered_eligible: number
          unregistered_treated: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          community?: string | null
          created_at?: string
          created_by?: string
          directly_observed?: boolean
          disease?: string
          distributor_name?: string | null
          drug?: string | null
          drug_batch?: string | null
          drug_expiry?: string | null
          facility_id?: string | null
          household_id: string
          id?: string
          module_id?: string | null
          notes?: string | null
          persons_absent?: number
          persons_eligible?: number
          persons_refused?: number
          persons_treated?: number
          project_id: string
          revisit_done?: boolean
          round_date?: string
          round_name: string
          round_type?: string
          supervisor_name?: string | null
          unregistered_eligible?: number
          unregistered_treated?: number
          updated_at?: string
        }
        Update: {
          community?: string | null
          created_at?: string
          created_by?: string
          directly_observed?: boolean
          disease?: string
          distributor_name?: string | null
          drug?: string | null
          drug_batch?: string | null
          drug_expiry?: string | null
          facility_id?: string | null
          household_id?: string
          id?: string
          module_id?: string | null
          notes?: string | null
          persons_absent?: number
          persons_eligible?: number
          persons_refused?: number
          persons_treated?: number
          project_id?: string
          revisit_done?: boolean
          round_date?: string
          round_name?: string
          round_type?: string
          supervisor_name?: string | null
          unregistered_eligible?: number
          unregistered_treated?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_mda_rounds_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "beneficiary_households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_mda_rounds_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "programme_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_mda_rounds_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      household_mda_treatments: {
        Row: {
          adverse_event: string | null
          adverse_event_serious: boolean
          age_years: number | null
          beneficiary_id: string | null
          created_at: string
          created_by: string
          directly_observed: boolean
          dose_basis: string | null
          dose_value: number | null
          drug: string | null
          household_id: string
          id: string
          member_id: string | null
          module_id: string | null
          not_eligible_reason: string | null
          notes: string | null
          outcome: string
          person_name: string
          project_id: string
          round_id: string
          sex: string | null
          tablets: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adverse_event?: string | null
          adverse_event_serious?: boolean
          age_years?: number | null
          beneficiary_id?: string | null
          created_at?: string
          created_by?: string
          directly_observed?: boolean
          dose_basis?: string | null
          dose_value?: number | null
          drug?: string | null
          household_id: string
          id?: string
          member_id?: string | null
          module_id?: string | null
          not_eligible_reason?: string | null
          notes?: string | null
          outcome?: string
          person_name: string
          project_id: string
          round_id: string
          sex?: string | null
          tablets?: number | null
          updated_at?: string
        }
        Update: {
          adverse_event?: string | null
          adverse_event_serious?: boolean
          age_years?: number | null
          beneficiary_id?: string | null
          created_at?: string
          created_by?: string
          directly_observed?: boolean
          dose_basis?: string | null
          dose_value?: number | null
          drug?: string | null
          household_id?: string
          id?: string
          member_id?: string | null
          module_id?: string | null
          not_eligible_reason?: string | null
          notes?: string | null
          outcome?: string
          person_name?: string
          project_id?: string
          round_id?: string
          sex?: string | null
          tablets?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_mda_treatments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_mda_treatments_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "household_mda_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          age_years: number | null
          beneficiary_id: string | null
          created_at: string
          created_by: string | null
          date_of_birth: string | null
          full_name: string
          height_cm: number | null
          household_id: string
          id: string
          is_alive: boolean
          is_breastfeeding: boolean
          is_pregnant: boolean
          module_id: string | null
          notes: string | null
          project_id: string
          relationship: string | null
          sex: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_years?: number | null
          beneficiary_id?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          full_name: string
          height_cm?: number | null
          household_id: string
          id?: string
          is_alive?: boolean
          is_breastfeeding?: boolean
          is_pregnant?: boolean
          module_id?: string | null
          notes?: string | null
          project_id: string
          relationship?: string | null
          sex?: string | null
          updated_at?: string
        }
        Update: {
          age_years?: number | null
          beneficiary_id?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          full_name?: string
          height_cm?: number | null
          household_id?: string
          id?: string
          is_alive?: boolean
          is_breastfeeding?: boolean
          is_pregnant?: boolean
          module_id?: string | null
          notes?: string | null
          project_id?: string
          relationship?: string | null
          sex?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_members_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "beneficiary_households"
            referencedColumns: ["id"]
          },
        ]
      }
      inactive_login_attempts: {
        Row: {
          attempted_user_id: string | null
          created_at: string
          email: string
          id: string
          ip_address: string | null
          metadata: NonNullable<Json>
          mode: string
          reason: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          attempted_user_id?: string | null
          created_at?: string
          email: string
          id?: string
          ip_address?: string | null
          metadata?: NonNullable<Json>
          mode?: string
          reason: string
          user_agent?: string | null
        }
        Update: {
          attempted_user_id?: string | null
          created_at?: string
          email?: string
          id?: string
          ip_address?: string | null
          metadata?: NonNullable<Json>
          mode?: string
          reason?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      integration_connections: {
        Row: {
          api_key_id: string | null
          app_kind: string
          auto_detect: boolean
          base_url: string | null
          created_at: string
          created_by: string | null
          direction: string
          external_fields: NonNullable<Json>
          id: string
          is_active: boolean
          mappings: NonNullable<Json>
          name: string
          project_id: string
          target_id: string
          target_label: string | null
          target_type: string
          updated_at: string
          webhook_endpoint_id: string | null
        }
        ComputedFields: never
        Insert: {
          api_key_id?: string | null
          app_kind?: string
          auto_detect?: boolean
          base_url?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          external_fields?: NonNullable<Json>
          id?: string
          is_active?: boolean
          mappings?: NonNullable<Json>
          name: string
          project_id: string
          target_id: string
          target_label?: string | null
          target_type: string
          updated_at?: string
          webhook_endpoint_id?: string | null
        }
        Update: {
          api_key_id?: string | null
          app_kind?: string
          auto_detect?: boolean
          base_url?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          external_fields?: NonNullable<Json>
          id?: string
          is_active?: boolean
          mappings?: NonNullable<Json>
          name?: string
          project_id?: string
          target_id?: string
          target_label?: string | null
          target_type?: string
          updated_at?: string
          webhook_endpoint_id?: string | null
        }
        Relationships: []
      }
      irf_archived_reports: {
        Row: {
          archived_by: string | null
          created_at: string
          id: string
          payload: NonNullable<Json>
          project_id: string | null
          reason: string | null
          report_id: string
        }
        ComputedFields: never
        Insert: {
          archived_by?: string | null
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          project_id?: string | null
          reason?: string | null
          report_id: string
        }
        Update: {
          archived_by?: string | null
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          project_id?: string | null
          reason?: string | null
          report_id?: string
        }
        Relationships: []
      }
      irf_form_access: {
        Row: {
          created_at: string
          created_by: string
          designation: string | null
          form_category: string
          grant_type: string
          id: string
          project_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          designation?: string | null
          form_category: string
          grant_type: string
          id?: string
          project_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          designation?: string | null
          form_category?: string
          grant_type?: string
          id?: string
          project_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      irf_reports: {
        Row: {
          answers: NonNullable<Json>
          attendance_men: number | null
          attendance_women: number | null
          cases_pending: number | null
          cases_resolved: number | null
          community_dialogue_location: string | null
          community_dialogue_sessions: number | null
          created_at: string
          created_by: string
          emirate_council_meetings: number | null
          emirate_council_support: string | null
          evidence: Json | null
          focal_person_name: string | null
          focal_person_phone: string | null
          followup_date: string | null
          form_category: string | null
          gps_lat: number | null
          gps_lng: number | null
          healthcare_facility_type: string | null
          healthcare_workers_engaged: number | null
          id: string
          iec_locations: string | null
          iec_materials_distributed: number | null
          iec_visibility: boolean | null
          issues_raised: string | null
          issues_resolved: string | null
          lga: string | null
          mdas_names: string | null
          mdas_visited_count: number | null
          ministry_department: string | null
          mosque_announcements: number | null
          narrative: string | null
          noncompliance_area: string | null
          noncompliance_cases: number | null
          noncompliance_household_id: string | null
          noncompliance_type: string | null
          outcome_level: string | null
          participation_level: string | null
          policy_makers_engaged: number | null
          policy_makers_names: string | null
          project_id: string | null
          questions_asked: number | null
          radio_estimated_reach: number | null
          radio_messages_aired: number | null
          religious_leaders_engaged: number | null
          religious_leaders_support_mode: string | null
          reporting_level: string | null
          reporting_month: string | null
          reporting_period: string | null
          resolution_method: string | null
          state: string | null
          state_advocacy_meetings: number | null
          state_advocacy_outcomes: string | null
          submission_status: string
          total_reach: number | null
          town_announcements: number | null
          traditional_leaders_engaged: number | null
          traditional_leaders_support: string | null
          updated_at: string
          visit_date: string | null
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          attendance_men?: number | null
          attendance_women?: number | null
          cases_pending?: number | null
          cases_resolved?: number | null
          community_dialogue_location?: string | null
          community_dialogue_sessions?: number | null
          created_at?: string
          created_by: string
          emirate_council_meetings?: number | null
          emirate_council_support?: string | null
          evidence?: Json | null
          focal_person_name?: string | null
          focal_person_phone?: string | null
          followup_date?: string | null
          form_category?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          healthcare_facility_type?: string | null
          healthcare_workers_engaged?: number | null
          id?: string
          iec_locations?: string | null
          iec_materials_distributed?: number | null
          iec_visibility?: boolean | null
          issues_raised?: string | null
          issues_resolved?: string | null
          lga?: string | null
          mdas_names?: string | null
          mdas_visited_count?: number | null
          ministry_department?: string | null
          mosque_announcements?: number | null
          narrative?: string | null
          noncompliance_area?: string | null
          noncompliance_cases?: number | null
          noncompliance_household_id?: string | null
          noncompliance_type?: string | null
          outcome_level?: string | null
          participation_level?: string | null
          policy_makers_engaged?: number | null
          policy_makers_names?: string | null
          project_id?: string | null
          questions_asked?: number | null
          radio_estimated_reach?: number | null
          radio_messages_aired?: number | null
          religious_leaders_engaged?: number | null
          religious_leaders_support_mode?: string | null
          reporting_level?: string | null
          reporting_month?: string | null
          reporting_period?: string | null
          resolution_method?: string | null
          state?: string | null
          state_advocacy_meetings?: number | null
          state_advocacy_outcomes?: string | null
          submission_status?: string
          total_reach?: number | null
          town_announcements?: number | null
          traditional_leaders_engaged?: number | null
          traditional_leaders_support?: string | null
          updated_at?: string
          visit_date?: string | null
          ward?: string | null
        }
        Update: {
          answers?: NonNullable<Json>
          attendance_men?: number | null
          attendance_women?: number | null
          cases_pending?: number | null
          cases_resolved?: number | null
          community_dialogue_location?: string | null
          community_dialogue_sessions?: number | null
          created_at?: string
          created_by?: string
          emirate_council_meetings?: number | null
          emirate_council_support?: string | null
          evidence?: Json | null
          focal_person_name?: string | null
          focal_person_phone?: string | null
          followup_date?: string | null
          form_category?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          healthcare_facility_type?: string | null
          healthcare_workers_engaged?: number | null
          id?: string
          iec_locations?: string | null
          iec_materials_distributed?: number | null
          iec_visibility?: boolean | null
          issues_raised?: string | null
          issues_resolved?: string | null
          lga?: string | null
          mdas_names?: string | null
          mdas_visited_count?: number | null
          ministry_department?: string | null
          mosque_announcements?: number | null
          narrative?: string | null
          noncompliance_area?: string | null
          noncompliance_cases?: number | null
          noncompliance_household_id?: string | null
          noncompliance_type?: string | null
          outcome_level?: string | null
          participation_level?: string | null
          policy_makers_engaged?: number | null
          policy_makers_names?: string | null
          project_id?: string | null
          questions_asked?: number | null
          radio_estimated_reach?: number | null
          radio_messages_aired?: number | null
          religious_leaders_engaged?: number | null
          religious_leaders_support_mode?: string | null
          reporting_level?: string | null
          reporting_month?: string | null
          reporting_period?: string | null
          resolution_method?: string | null
          state?: string | null
          state_advocacy_meetings?: number | null
          state_advocacy_outcomes?: string | null
          submission_status?: string
          total_reach?: number | null
          town_announcements?: number | null
          traditional_leaders_engaged?: number | null
          traditional_leaders_support?: string | null
          updated_at?: string
          visit_date?: string | null
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "irf_reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      kobo_form_configs: {
        Row: {
          active_version_number: number
          api_token: string
          created_at: string
          created_by: string | null
          field_mappings: NonNullable<Json>
          form_status: string
          form_title: string | null
          form_uid: string
          has_api_token: boolean | null
          id: string
          kobo_server_url: string
          last_deployed_at: string | null
          last_inspected_at: string | null
          project_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_version_number?: number
          api_token: string
          created_at?: string
          created_by?: string | null
          field_mappings?: NonNullable<Json>
          form_status?: string
          form_title?: string | null
          form_uid: string
          has_api_token?: never
          id?: string
          kobo_server_url?: string
          last_deployed_at?: string | null
          last_inspected_at?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Update: {
          active_version_number?: number
          api_token?: string
          created_at?: string
          created_by?: string | null
          field_mappings?: NonNullable<Json>
          form_status?: string
          form_title?: string | null
          form_uid?: string
          has_api_token?: never
          id?: string
          kobo_server_url?: string
          last_deployed_at?: string | null
          last_inspected_at?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kobo_form_configs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      kobo_mapping_history: {
        Row: {
          change_summary: string
          config_id: string
          created_at: string
          created_by: string
          field_mappings: NonNullable<Json>
          form_uid: string
          id: string
          project_id: string | null
          version_number: number
        }
        ComputedFields: never
        Insert: {
          change_summary?: string
          config_id: string
          created_at?: string
          created_by: string
          field_mappings?: NonNullable<Json>
          form_uid: string
          id?: string
          project_id?: string | null
          version_number: number
        }
        Update: {
          change_summary?: string
          config_id?: string
          created_at?: string
          created_by?: string
          field_mappings?: NonNullable<Json>
          form_uid?: string
          id?: string
          project_id?: string | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "kobo_mapping_history_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "kobo_form_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kobo_mapping_history_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      kobo_sync_events: {
        Row: {
          created_at: string
          entry_id: string | null
          id: string
          kobo_uuid: string | null
          message: string | null
          project_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id?: string | null
          id?: string
          kobo_uuid?: string | null
          message?: string | null
          project_id?: string | null
          status: string
        }
        Update: {
          created_at?: string
          entry_id?: string | null
          id?: string
          kobo_uuid?: string | null
          message?: string | null
          project_id?: string | null
          status?: string
        }
        Relationships: []
      }
      kobo_webhook_events: {
        Row: {
          created_at: string
          error: string | null
          id: string
          kobo_uuid: string | null
          mapping_version_number: number | null
          matched_entry_id: string | null
          payload: NonNullable<Json>
          source: string
          status: string
          submitted_at: string | null
          submitted_by_kobo: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          kobo_uuid?: string | null
          mapping_version_number?: number | null
          matched_entry_id?: string | null
          payload: NonNullable<Json>
          source?: string
          status?: string
          submitted_at?: string | null
          submitted_by_kobo?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          kobo_uuid?: string | null
          mapping_version_number?: number | null
          matched_entry_id?: string | null
          payload?: NonNullable<Json>
          source?: string
          status?: string
          submitted_at?: string | null
          submitted_by_kobo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kobo_webhook_events_matched_entry_id_fkey"
            columns: ["matched_entry_id"]
            isOneToOne: false
            referencedRelation: "microplan_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kobo_webhook_events_matched_entry_id_fkey"
            columns: ["matched_entry_id"]
            isOneToOne: false
            referencedRelation: "v_microplan_entries_enriched"
            referencedColumns: ["id"]
          },
        ]
      }
      kobo_webhook_secrets: {
        Row: {
          active: boolean
          created_at: string
          deactivated_at: string | null
          id: string
          rotated_by: string | null
          rotated_by_email: string | null
          secret: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          deactivated_at?: string | null
          id?: string
          rotated_by?: string | null
          rotated_by_email?: string | null
          secret: string
        }
        Update: {
          active?: boolean
          created_at?: string
          deactivated_at?: string | null
          id?: string
          rotated_by?: string | null
          rotated_by_email?: string | null
          secret?: string
        }
        Relationships: []
      }
      land_features: {
        Row: {
          created_at: string
          feature: string
          first_seen_by: string | null
          id: string
          latitude: number
          lga: string | null
          longitude: number
          name: string
          population: number | null
          source_kind: string
          source_ref: string
          source_url: string | null
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feature: string
          first_seen_by?: string | null
          id?: string
          latitude: number
          lga?: string | null
          longitude: number
          name: string
          population?: number | null
          source_kind: string
          source_ref: string
          source_url?: string | null
          state?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          feature?: string
          first_seen_by?: string | null
          id?: string
          latitude?: number
          lga?: string | null
          longitude?: number
          name?: string
          population?: number | null
          source_kind?: string
          source_ref?: string
          source_url?: string | null
          state?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      learning_log_entries: {
        Row: {
          author_name: string | null
          category: string
          created_at: string
          created_by: string
          description: string
          feature: string
          field_issue: string | null
          id: string
          resolution: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          category?: string
          created_at?: string
          created_by?: string
          description?: string
          feature: string
          field_issue?: string | null
          id?: string
          resolution?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          author_name?: string | null
          category?: string
          created_at?: string
          created_by?: string
          description?: string
          feature?: string
          field_issue?: string | null
          id?: string
          resolution?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      lesion_stage_models: {
        Row: {
          accuracy: number | null
          classes: NonNullable<Json>
          condition: string
          created_at: string
          features: NonNullable<Json>
          id: string
          means: NonNullable<Json>
          project_id: string
          samples: number
          scales: NonNullable<Json>
          trained_at: string
          trained_by: string | null
          updated_at: string
          weights: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          classes?: NonNullable<Json>
          condition: string
          created_at?: string
          features?: NonNullable<Json>
          id?: string
          means?: NonNullable<Json>
          project_id: string
          samples?: number
          scales?: NonNullable<Json>
          trained_at?: string
          trained_by?: string | null
          updated_at?: string
          weights?: NonNullable<Json>
        }
        Update: {
          accuracy?: number | null
          classes?: NonNullable<Json>
          condition?: string
          created_at?: string
          features?: NonNullable<Json>
          id?: string
          means?: NonNullable<Json>
          project_id?: string
          samples?: number
          scales?: NonNullable<Json>
          trained_at?: string
          trained_by?: string | null
          updated_at?: string
          weights?: NonNullable<Json>
        }
        Relationships: []
      }
      livelihood_assessments: {
        Row: {
          answers: NonNullable<Json>
          assessed_by: string | null
          assessed_on: string
          beneficiary_id: string
          created_at: string
          decision: string
          decision_notes: string | null
          domain_scores: NonNullable<Json>
          id: string
          module_id: string | null
          opportunity_id: string | null
          priority_band: string | null
          project_id: string
          readiness_score: number
          recommended_package: string | null
          updated_at: string
          vulnerability_score: number
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          assessed_by?: string | null
          assessed_on?: string
          beneficiary_id: string
          created_at?: string
          decision?: string
          decision_notes?: string | null
          domain_scores?: NonNullable<Json>
          id?: string
          module_id?: string | null
          opportunity_id?: string | null
          priority_band?: string | null
          project_id: string
          readiness_score?: number
          recommended_package?: string | null
          updated_at?: string
          vulnerability_score?: number
        }
        Update: {
          answers?: NonNullable<Json>
          assessed_by?: string | null
          assessed_on?: string
          beneficiary_id?: string
          created_at?: string
          decision?: string
          decision_notes?: string | null
          domain_scores?: NonNullable<Json>
          id?: string
          module_id?: string | null
          opportunity_id?: string | null
          priority_band?: string | null
          project_id?: string
          readiness_score?: number
          recommended_package?: string | null
          updated_at?: string
          vulnerability_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "livelihood_assessments_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "livelihood_opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      livelihood_opportunities: {
        Row: {
          community: string | null
          created_at: string
          created_by: string | null
          id: string
          lga: string | null
          module_id: string | null
          notes: string | null
          one_per_household: boolean
          opportunity_type: string | null
          partner: string | null
          project_id: string
          quota_disability_pct: number
          quota_women_pct: number
          start_date: string | null
          state: string | null
          status: string
          target_beneficiaries: number
          title: string
          updated_at: string
          venue_latitude: number | null
          venue_longitude: number | null
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          community?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          lga?: string | null
          module_id?: string | null
          notes?: string | null
          one_per_household?: boolean
          opportunity_type?: string | null
          partner?: string | null
          project_id: string
          quota_disability_pct?: number
          quota_women_pct?: number
          start_date?: string | null
          state?: string | null
          status?: string
          target_beneficiaries?: number
          title: string
          updated_at?: string
          venue_latitude?: number | null
          venue_longitude?: number | null
          ward?: string | null
        }
        Update: {
          community?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          lga?: string | null
          module_id?: string | null
          notes?: string | null
          one_per_household?: boolean
          opportunity_type?: string | null
          partner?: string | null
          project_id?: string
          quota_disability_pct?: number
          quota_women_pct?: number
          start_date?: string | null
          state?: string | null
          status?: string
          target_beneficiaries?: number
          title?: string
          updated_at?: string
          venue_latitude?: number | null
          venue_longitude?: number | null
          ward?: string | null
        }
        Relationships: []
      }
      livelihood_verifications: {
        Row: {
          assessment_id: string | null
          beneficiary_id: string
          created_at: string
          finding: string
          id: string
          latitude: number | null
          longitude: number | null
          module_id: string | null
          notes: string | null
          observed: NonNullable<Json>
          observed_vulnerability: number | null
          opportunity_id: string | null
          predicted_vulnerability: number | null
          project_id: string
          recommendation: string | null
          updated_at: string
          verifier_id: string | null
          verifier_name: string | null
          verifier_role: string | null
          visit_date: string
        }
        ComputedFields: never
        Insert: {
          assessment_id?: string | null
          beneficiary_id: string
          created_at?: string
          finding?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          module_id?: string | null
          notes?: string | null
          observed?: NonNullable<Json>
          observed_vulnerability?: number | null
          opportunity_id?: string | null
          predicted_vulnerability?: number | null
          project_id: string
          recommendation?: string | null
          updated_at?: string
          verifier_id?: string | null
          verifier_name?: string | null
          verifier_role?: string | null
          visit_date?: string
        }
        Update: {
          assessment_id?: string | null
          beneficiary_id?: string
          created_at?: string
          finding?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          module_id?: string | null
          notes?: string | null
          observed?: NonNullable<Json>
          observed_vulnerability?: number | null
          opportunity_id?: string | null
          predicted_vulnerability?: number | null
          project_id?: string
          recommendation?: string | null
          updated_at?: string
          verifier_id?: string | null
          verifier_name?: string | null
          verifier_role?: string | null
          visit_date?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          accuracy: number | null
          altitude: number | null
          battery_level: number | null
          created_at: string
          heading: number | null
          id: string
          latitude: number
          longitude: number
          recorded_at: string
          speed: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          altitude?: number | null
          battery_level?: number | null
          created_at?: string
          heading?: number | null
          id?: string
          latitude: number
          longitude: number
          recorded_at?: string
          speed?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          accuracy?: number | null
          altitude?: number | null
          battery_level?: number | null
          created_at?: string
          heading?: number | null
          id?: string
          latitude?: number
          longitude?: number
          recorded_at?: string
          speed?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      lqas_lots: {
        Row: {
          covered_count: number | null
          created_at: string
          data_source: string | null
          households: number
          id: string
          lat: number | null
          lng: number | null
          lot_key: string
          lot_name: string
          lot_type: string
          mop_up_due: string | null
          mop_up_required: boolean
          population: number
          result_at: string | null
          risk_flags: string[]
          round_id: string
          sampled_count: number | null
          security_status: string
          status: string
          supervisor_id: string | null
        }
        ComputedFields: never
        Insert: {
          covered_count?: number | null
          created_at?: string
          data_source?: string | null
          households?: number
          id?: string
          lat?: number | null
          lng?: number | null
          lot_key: string
          lot_name: string
          lot_type: string
          mop_up_due?: string | null
          mop_up_required?: boolean
          population?: number
          result_at?: string | null
          risk_flags?: string[]
          round_id: string
          sampled_count?: number | null
          security_status?: string
          status?: string
          supervisor_id?: string | null
        }
        Update: {
          covered_count?: number | null
          created_at?: string
          data_source?: string | null
          households?: number
          id?: string
          lat?: number | null
          lng?: number | null
          lot_key?: string
          lot_name?: string
          lot_type?: string
          mop_up_due?: string | null
          mop_up_required?: boolean
          population?: number
          result_at?: string | null
          risk_flags?: string[]
          round_id?: string
          sampled_count?: number | null
          security_status?: string
          status?: string
          supervisor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lqas_lots_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "lqas_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      lqas_results: {
        Row: {
          collection_date: string | null
          community_name: string | null
          covered: number
          created_at: string
          eu_level: string
          eu_name: string
          flhf_name: string | null
          id: string
          idempotency_key: string
          lga: string | null
          lot_id: string | null
          payload: NonNullable<Json>
          project_id: string
          round_id: string | null
          sampled: number
          security_mode: boolean
          source: string
          state: string | null
          submitted_at: string | null
          submitted_by: string | null
          team: string | null
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          collection_date?: string | null
          community_name?: string | null
          covered: number
          created_at?: string
          eu_level?: string
          eu_name: string
          flhf_name?: string | null
          id?: string
          idempotency_key: string
          lga?: string | null
          lot_id?: string | null
          payload?: NonNullable<Json>
          project_id: string
          round_id?: string | null
          sampled: number
          security_mode?: boolean
          source?: string
          state?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          team?: string | null
          updated_at?: string
          ward?: string | null
        }
        Update: {
          collection_date?: string | null
          community_name?: string | null
          covered?: number
          created_at?: string
          eu_level?: string
          eu_name?: string
          flhf_name?: string | null
          id?: string
          idempotency_key?: string
          lga?: string | null
          lot_id?: string | null
          payload?: NonNullable<Json>
          project_id?: string
          round_id?: string | null
          sampled?: number
          security_mode?: boolean
          source?: string
          state?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          team?: string | null
          updated_at?: string
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lqas_results_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lqas_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lqas_results_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "lqas_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      lqas_rounds: {
        Row: {
          campaign_reference: string | null
          created_at: string
          created_by: string
          decision_rule: number
          disease: string
          drug: string | null
          eligibility: string | null
          eu_key: string
          eu_level: string
          eu_name: string
          id: string
          indicator: string | null
          lower_threshold: number
          project_id: string
          sample_n: number
          sampling_snapshot: Json | null
          status: string
          upper_threshold: number
          verification_date: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_reference?: string | null
          created_at?: string
          created_by?: string
          decision_rule: number
          disease: string
          drug?: string | null
          eligibility?: string | null
          eu_key: string
          eu_level: string
          eu_name: string
          id?: string
          indicator?: string | null
          lower_threshold?: number
          project_id: string
          sample_n?: number
          sampling_snapshot?: Json | null
          status?: string
          upper_threshold?: number
          verification_date?: string | null
        }
        Update: {
          campaign_reference?: string | null
          created_at?: string
          created_by?: string
          decision_rule?: number
          disease?: string
          drug?: string | null
          eligibility?: string | null
          eu_key?: string
          eu_level?: string
          eu_name?: string
          id?: string
          indicator?: string | null
          lower_threshold?: number
          project_id?: string
          sample_n?: number
          sampling_snapshot?: Json | null
          status?: string
          upper_threshold?: number
          verification_date?: string | null
        }
        Relationships: []
      }
      mda_archived_submissions: {
        Row: {
          archived_at: string
          archived_by: string | null
          created_at: string
          data: NonNullable<Json>
          form_id: string
          id: string
          location: Json | null
          status: string
          submission_type: string
          submitted_at: string | null
          synced_at: string | null
          updated_at: string
          user_id: string
          within_geofence: boolean | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          archived_by?: string | null
          created_at?: string
          data?: NonNullable<Json>
          form_id: string
          id: string
          location?: Json | null
          status?: string
          submission_type?: string
          submitted_at?: string | null
          synced_at?: string | null
          updated_at?: string
          user_id: string
          within_geofence?: boolean | null
        }
        Update: {
          archived_at?: string
          archived_by?: string | null
          created_at?: string
          data?: NonNullable<Json>
          form_id?: string
          id?: string
          location?: Json | null
          status?: string
          submission_type?: string
          submitted_at?: string | null
          synced_at?: string | null
          updated_at?: string
          user_id?: string
          within_geofence?: boolean | null
        }
        Relationships: []
      }
      mda_checklist_copy_hidden: {
        Row: {
          hidden: boolean
          project_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          hidden?: boolean
          project_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          hidden?: boolean
          project_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mda_checklist_copy_hidden_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      mda_lens_access_events: {
        Row: {
          access_granted: boolean | null
          created_at: string
          detail: NonNullable<Json>
          event_type: string
          grant_state: string | null
          id: string
          latency_ms: number | null
          page: string | null
          tab: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_granted?: boolean | null
          created_at?: string
          detail?: NonNullable<Json>
          event_type: string
          grant_state?: string | null
          id?: string
          latency_ms?: number | null
          page?: string | null
          tab?: string | null
          user_id: string
        }
        Update: {
          access_granted?: boolean | null
          created_at?: string
          detail?: NonNullable<Json>
          event_type?: string
          grant_state?: string | null
          id?: string
          latency_ms?: number | null
          page?: string | null
          tab?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mda_lens_grants: {
        Row: {
          campaign_types: string[]
          can_export: boolean
          created_at: string
          enabled: boolean
          granted_by: string | null
          id: string
          lgas: string[]
          microplan_tabs: string[]
          project_ids: string[]
          states: string[]
          supervisory_tabs: string[]
          updated_at: string
          user_id: string
          wards: string[]
        }
        ComputedFields: never
        Insert: {
          campaign_types?: string[]
          can_export?: boolean
          created_at?: string
          enabled?: boolean
          granted_by?: string | null
          id?: string
          lgas?: string[]
          microplan_tabs?: string[]
          project_ids?: string[]
          states?: string[]
          supervisory_tabs?: string[]
          updated_at?: string
          user_id: string
          wards?: string[]
        }
        Update: {
          campaign_types?: string[]
          can_export?: boolean
          created_at?: string
          enabled?: boolean
          granted_by?: string | null
          id?: string
          lgas?: string[]
          microplan_tabs?: string[]
          project_ids?: string[]
          states?: string[]
          supervisory_tabs?: string[]
          updated_at?: string
          user_id?: string
          wards?: string[]
        }
        Relationships: []
      }
      mda_sync_job_runs: {
        Row: {
          details: NonNullable<Json>
          error: string | null
          finished_at: string | null
          forms_scanned: number
          id: string
          references_promoted: number
          references_scanned: number
          started_at: string
          status: string
          submissions_rewritten: number
          submissions_scanned: number
        }
        ComputedFields: never
        Insert: {
          details?: NonNullable<Json>
          error?: string | null
          finished_at?: string | null
          forms_scanned?: number
          id?: string
          references_promoted?: number
          references_scanned?: number
          started_at?: string
          status?: string
          submissions_rewritten?: number
          submissions_scanned?: number
        }
        Update: {
          details?: NonNullable<Json>
          error?: string | null
          finished_at?: string | null
          forms_scanned?: number
          id?: string
          references_promoted?: number
          references_scanned?: number
          started_at?: string
          status?: string
          submissions_rewritten?: number
          submissions_scanned?: number
        }
        Relationships: []
      }
      mda_tile_icons: {
        Row: {
          form_id: string
          icon_url: string
          id: string
          tile_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          form_id: string
          icon_url: string
          id?: string
          tile_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          form_id?: string
          icon_url?: string
          id?: string
          tile_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      meeting_action_points: {
        Row: {
          action_point: string
          completed_at: string | null
          created_at: string
          created_by: string
          due_date: string
          id: string
          last_reminder_stage: string
          meeting_date: string | null
          meeting_title: string
          meeting_type: string | null
          non_implementation_reason: string | null
          priority: string
          programme_area: string
          progress_notes: string | null
          project_id: string | null
          reason_provided_at: string | null
          responsible_email: string | null
          responsible_person: string
          responsible_user_id: string | null
          start_date: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_point: string
          completed_at?: string | null
          created_at?: string
          created_by: string
          due_date: string
          id?: string
          last_reminder_stage?: string
          meeting_date?: string | null
          meeting_title: string
          meeting_type?: string | null
          non_implementation_reason?: string | null
          priority?: string
          programme_area?: string
          progress_notes?: string | null
          project_id?: string | null
          reason_provided_at?: string | null
          responsible_email?: string | null
          responsible_person: string
          responsible_user_id?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          action_point?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          due_date?: string
          id?: string
          last_reminder_stage?: string
          meeting_date?: string | null
          meeting_title?: string
          meeting_type?: string | null
          non_implementation_reason?: string | null
          priority?: string
          programme_area?: string
          progress_notes?: string | null
          project_id?: string | null
          reason_provided_at?: string | null
          responsible_email?: string | null
          responsible_person?: string
          responsible_user_id?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      mesh_signaling: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          from_peer: string
          id: string
          kind: string
          payload: NonNullable<Json>
          room_id: string
          to_peer: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          expires_at?: string
          from_peer: string
          id?: string
          kind: string
          payload: NonNullable<Json>
          room_id: string
          to_peer?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          from_peer?: string
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          room_id?: string
          to_peer?: string | null
        }
        Relationships: []
      }
      mesh_sync_relays: {
        Row: {
          created_at: string
          enabled: boolean
          granted_by: string
          id: string
          notes: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          granted_by: string
          id?: string
          notes?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          granted_by?: string
          id?: string
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mesh_sync_transfers: {
        Row: {
          forwarded_at: string
          id: string
          origin_user_id: string
          payload_size_bytes: number | null
          relay_user_id: string
          submission_id: string | null
          transport: string
        }
        ComputedFields: never
        Insert: {
          forwarded_at?: string
          id?: string
          origin_user_id: string
          payload_size_bytes?: number | null
          relay_user_id: string
          submission_id?: string | null
          transport?: string
        }
        Update: {
          forwarded_at?: string
          id?: string
          origin_user_id?: string
          payload_size_bytes?: number | null
          relay_user_id?: string
          submission_id?: string | null
          transport?: string
        }
        Relationships: []
      }
      message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_read_receipts: {
        Row: {
          id: string
          message_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          message_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          id?: string
          message_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_read_receipts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      microplan_allocation_history: {
        Row: {
          action: string
          allocation_id: string | null
          campaign_type: string | null
          changed_at: string
          changed_by: string
          id: string
          lga: string
          medicine_name: string | null
          new_amount: number | null
          notes: string | null
          old_amount: number | null
          project_id: string
          reviewed: boolean
          reviewed_at: string | null
          reviewed_by: string | null
          state: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          action: string
          allocation_id?: string | null
          campaign_type?: string | null
          changed_at?: string
          changed_by: string
          id?: string
          lga: string
          medicine_name?: string | null
          new_amount?: number | null
          notes?: string | null
          old_amount?: number | null
          project_id: string
          reviewed?: boolean
          reviewed_at?: string | null
          reviewed_by?: string | null
          state?: string | null
          year?: number | null
        }
        Update: {
          action?: string
          allocation_id?: string | null
          campaign_type?: string | null
          changed_at?: string
          changed_by?: string
          id?: string
          lga?: string
          medicine_name?: string | null
          new_amount?: number | null
          notes?: string | null
          old_amount?: number | null
          project_id?: string
          reviewed?: boolean
          reviewed_at?: string | null
          reviewed_by?: string | null
          state?: string | null
          year?: number | null
        }
        Relationships: []
      }
      microplan_coverage: {
        Row: {
          community_name: string | null
          created_at: string
          doses_administered: number | null
          flhf_name: string | null
          id: string
          idempotency_key: string
          kobo_form_uid: string | null
          latitude: number | null
          lga: string | null
          longitude: number | null
          missed_population: number | null
          notes: string | null
          payload: Json | null
          project_id: string | null
          refusals: number | null
          state: string | null
          submitted_at: string | null
          submitted_by: string | null
          total_treated: number | null
          total_vaccinated: number | null
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          community_name?: string | null
          created_at?: string
          doses_administered?: number | null
          flhf_name?: string | null
          id?: string
          idempotency_key: string
          kobo_form_uid?: string | null
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          missed_population?: number | null
          notes?: string | null
          payload?: Json | null
          project_id?: string | null
          refusals?: number | null
          state?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          total_treated?: number | null
          total_vaccinated?: number | null
          updated_at?: string
          ward?: string | null
        }
        Update: {
          community_name?: string | null
          created_at?: string
          doses_administered?: number | null
          flhf_name?: string | null
          id?: string
          idempotency_key?: string
          kobo_form_uid?: string | null
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          missed_population?: number | null
          notes?: string | null
          payload?: Json | null
          project_id?: string | null
          refusals?: number | null
          state?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          total_treated?: number | null
          total_vaccinated?: number | null
          updated_at?: string
          ward?: string | null
        }
        Relationships: []
      }
      microplan_delete_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decider_reason: string | null
          entry_id: string
          id: string
          project_id: string | null
          requester_id: string
          requester_reason: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decider_reason?: string | null
          entry_id: string
          id?: string
          project_id?: string | null
          requester_id: string
          requester_reason: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decider_reason?: string | null
          entry_id?: string
          id?: string
          project_id?: string | null
          requester_id?: string
          requester_reason?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "microplan_delete_requests_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "microplan_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "microplan_delete_requests_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "v_microplan_entries_enriched"
            referencedColumns: ["id"]
          },
        ]
      }
      microplan_designation_assignments: {
        Row: {
          communities: string[]
          created_at: string
          designation: Database["public"]["Enums"]["microplan_designation"]
          flhfs: string[]
          granted_by: string
          id: string
          label: string | null
          lgas: string[]
          notes: string | null
          settlements: string[]
          states: string[]
          updated_at: string
          user_id: string
          wards: string[]
        }
        ComputedFields: never
        Insert: {
          communities?: string[]
          created_at?: string
          designation: Database["public"]["Enums"]["microplan_designation"]
          flhfs?: string[]
          granted_by: string
          id?: string
          label?: string | null
          lgas?: string[]
          notes?: string | null
          settlements?: string[]
          states?: string[]
          updated_at?: string
          user_id: string
          wards?: string[]
        }
        Update: {
          communities?: string[]
          created_at?: string
          designation?: Database["public"]["Enums"]["microplan_designation"]
          flhfs?: string[]
          granted_by?: string
          id?: string
          label?: string | null
          lgas?: string[]
          notes?: string | null
          settlements?: string[]
          states?: string[]
          updated_at?: string
          user_id?: string
          wards?: string[]
        }
        Relationships: []
      }
      microplan_entries: {
        Row: {
          accessibility: string | null
          campaign_type: string | null
          catchment_boundary: Json | null
          cdd_account_name: string | null
          cdd_account_number: string | null
          cdd_bank: string | null
          cdd_details: NonNullable<Json>
          cdd_from_community: boolean | null
          cdd_names: string | null
          cdd_phone_numbers: string | null
          collector_label: string | null
          community_distance_to_flhf_km: number | null
          community_gps_accuracy: number | null
          community_lat_override: number | null
          community_latitude: number | null
          community_leader_name: string | null
          community_leader_phone: string | null
          community_lng_override: number | null
          community_longitude: number | null
          community_name: string
          coverage_target_population: number | null
          created_at: string
          created_by: string | null
          device_id: string | null
          estimated_adults_15_plus: number | null
          estimated_children_0_4: number | null
          estimated_children_5_14: number | null
          estimated_total_population: number | null
          external_ref: string | null
          extra_metadata: NonNullable<Json>
          flhf_account_name: string | null
          flhf_account_number: string | null
          flhf_bank: string | null
          flhf_incharge_name: string | null
          flhf_incharge_phone: string | null
          flhf_lat_override: number | null
          flhf_latitude: number | null
          flhf_lng_override: number | null
          flhf_longitude: number | null
          flhf_name: string
          geotagged: boolean
          gps_overridden_at: string | null
          gps_overridden_by: string | null
          households_treated: number | null
          id: string
          idempotency_key: string | null
          is_custom_location: boolean
          kobo_submission_id: string | null
          lga: string
          mda_type: string | null
          medicine_returns: Json | null
          medicine_reversed_other: string | null
          medicine_reversed_to: string | null
          medicine_used: number | null
          notes: string | null
          number_of_households: number | null
          population_source: string | null
          project_id: string
          pwd_albinism: number | null
          pwd_communication: number | null
          pwd_hearing: number | null
          pwd_intellectual: number | null
          pwd_physical: number | null
          pwd_selfcare: number | null
          pwd_total: number | null
          pwd_visual: number | null
          security_clearance: string | null
          settlement_distance_to_flhf_km: number | null
          settlement_lat_override: number | null
          settlement_latitude: number | null
          settlement_lng_override: number | null
          settlement_longitude: number | null
          settlement_mai_unguwa: string | null
          settlement_name: string | null
          state: string
          status: string
          terrain_type: string | null
          total_households_reported: number | null
          total_households_treated: number | null
          total_treated: number | null
          trachoma_0_5_months: number | null
          trachoma_1_9_female: number | null
          trachoma_1_9_male: number | null
          trachoma_15_plus: number | null
          trachoma_6m_6y: number | null
          trachoma_7_14y: number | null
          updated_at: string
          updated_by: string | null
          ward: string
          year_of_microplanning: number | null
        }
        ComputedFields: never
        Insert: {
          accessibility?: string | null
          campaign_type?: string | null
          catchment_boundary?: Json | null
          cdd_account_name?: string | null
          cdd_account_number?: string | null
          cdd_bank?: string | null
          cdd_details?: NonNullable<Json>
          cdd_from_community?: boolean | null
          cdd_names?: string | null
          cdd_phone_numbers?: string | null
          collector_label?: string | null
          community_distance_to_flhf_km?: number | null
          community_gps_accuracy?: number | null
          community_lat_override?: number | null
          community_latitude?: number | null
          community_leader_name?: string | null
          community_leader_phone?: string | null
          community_lng_override?: number | null
          community_longitude?: number | null
          community_name: string
          coverage_target_population?: number | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          estimated_adults_15_plus?: number | null
          estimated_children_0_4?: number | null
          estimated_children_5_14?: number | null
          estimated_total_population?: number | null
          external_ref?: string | null
          extra_metadata?: NonNullable<Json>
          flhf_account_name?: string | null
          flhf_account_number?: string | null
          flhf_bank?: string | null
          flhf_incharge_name?: string | null
          flhf_incharge_phone?: string | null
          flhf_lat_override?: number | null
          flhf_latitude?: number | null
          flhf_lng_override?: number | null
          flhf_longitude?: number | null
          flhf_name?: string
          geotagged?: boolean
          gps_overridden_at?: string | null
          gps_overridden_by?: string | null
          households_treated?: number | null
          id?: string
          idempotency_key?: string | null
          is_custom_location?: boolean
          kobo_submission_id?: string | null
          lga: string
          mda_type?: string | null
          medicine_returns?: Json | null
          medicine_reversed_other?: string | null
          medicine_reversed_to?: string | null
          medicine_used?: number | null
          notes?: string | null
          number_of_households?: number | null
          population_source?: string | null
          project_id: string
          pwd_albinism?: number | null
          pwd_communication?: number | null
          pwd_hearing?: number | null
          pwd_intellectual?: number | null
          pwd_physical?: number | null
          pwd_selfcare?: number | null
          pwd_total?: number | null
          pwd_visual?: number | null
          security_clearance?: string | null
          settlement_distance_to_flhf_km?: number | null
          settlement_lat_override?: number | null
          settlement_latitude?: number | null
          settlement_lng_override?: number | null
          settlement_longitude?: number | null
          settlement_mai_unguwa?: string | null
          settlement_name?: string | null
          state: string
          status?: string
          terrain_type?: string | null
          total_households_reported?: number | null
          total_households_treated?: number | null
          total_treated?: number | null
          trachoma_0_5_months?: number | null
          trachoma_1_9_female?: number | null
          trachoma_1_9_male?: number | null
          trachoma_15_plus?: number | null
          trachoma_6m_6y?: number | null
          trachoma_7_14y?: number | null
          updated_at?: string
          updated_by?: string | null
          ward: string
          year_of_microplanning?: number | null
        }
        Update: {
          accessibility?: string | null
          campaign_type?: string | null
          catchment_boundary?: Json | null
          cdd_account_name?: string | null
          cdd_account_number?: string | null
          cdd_bank?: string | null
          cdd_details?: NonNullable<Json>
          cdd_from_community?: boolean | null
          cdd_names?: string | null
          cdd_phone_numbers?: string | null
          collector_label?: string | null
          community_distance_to_flhf_km?: number | null
          community_gps_accuracy?: number | null
          community_lat_override?: number | null
          community_latitude?: number | null
          community_leader_name?: string | null
          community_leader_phone?: string | null
          community_lng_override?: number | null
          community_longitude?: number | null
          community_name?: string
          coverage_target_population?: number | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          estimated_adults_15_plus?: number | null
          estimated_children_0_4?: number | null
          estimated_children_5_14?: number | null
          estimated_total_population?: number | null
          external_ref?: string | null
          extra_metadata?: NonNullable<Json>
          flhf_account_name?: string | null
          flhf_account_number?: string | null
          flhf_bank?: string | null
          flhf_incharge_name?: string | null
          flhf_incharge_phone?: string | null
          flhf_lat_override?: number | null
          flhf_latitude?: number | null
          flhf_lng_override?: number | null
          flhf_longitude?: number | null
          flhf_name?: string
          geotagged?: boolean
          gps_overridden_at?: string | null
          gps_overridden_by?: string | null
          households_treated?: number | null
          id?: string
          idempotency_key?: string | null
          is_custom_location?: boolean
          kobo_submission_id?: string | null
          lga?: string
          mda_type?: string | null
          medicine_returns?: Json | null
          medicine_reversed_other?: string | null
          medicine_reversed_to?: string | null
          medicine_used?: number | null
          notes?: string | null
          number_of_households?: number | null
          population_source?: string | null
          project_id?: string
          pwd_albinism?: number | null
          pwd_communication?: number | null
          pwd_hearing?: number | null
          pwd_intellectual?: number | null
          pwd_physical?: number | null
          pwd_selfcare?: number | null
          pwd_total?: number | null
          pwd_visual?: number | null
          security_clearance?: string | null
          settlement_distance_to_flhf_km?: number | null
          settlement_lat_override?: number | null
          settlement_latitude?: number | null
          settlement_lng_override?: number | null
          settlement_longitude?: number | null
          settlement_mai_unguwa?: string | null
          settlement_name?: string | null
          state?: string
          status?: string
          terrain_type?: string | null
          total_households_reported?: number | null
          total_households_treated?: number | null
          total_treated?: number | null
          trachoma_0_5_months?: number | null
          trachoma_1_9_female?: number | null
          trachoma_1_9_male?: number | null
          trachoma_15_plus?: number | null
          trachoma_6m_6y?: number | null
          trachoma_7_14y?: number | null
          updated_at?: string
          updated_by?: string | null
          ward?: string
          year_of_microplanning?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "microplan_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      microplan_form_access: {
        Row: {
          created_at: string
          granted_by: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      microplan_geo_exclusions: {
        Row: {
          archived_at: string
          created_at: string
          created_by: string | null
          ex_key: string
          id: string
          level: string
          lga: string | null
          population: number
          project_id: string | null
          records: number
          scope_id: string
          state: string | null
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          created_at?: string
          created_by?: string | null
          ex_key: string
          id?: string
          level: string
          lga?: string | null
          population?: number
          project_id?: string | null
          records?: number
          scope_id: string
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Update: {
          archived_at?: string
          created_at?: string
          created_by?: string | null
          ex_key?: string
          id?: string
          level?: string
          lga?: string | null
          population?: number
          project_id?: string | null
          records?: number
          scope_id?: string
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Relationships: []
      }
      microplan_medicine_allocations: {
        Row: {
          amount: number
          campaign_type: string | null
          community_snapshot: Json | null
          created_at: string
          created_by: string
          flhf: string | null
          id: string
          jrsm_target: number | null
          lga: string
          medicine_name: string | null
          notes: string | null
          project_id: string
          state: string | null
          updated_at: string
          updated_by: string | null
          ward: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          campaign_type?: string | null
          community_snapshot?: Json | null
          created_at?: string
          created_by: string
          flhf?: string | null
          id?: string
          jrsm_target?: number | null
          lga: string
          medicine_name?: string | null
          notes?: string | null
          project_id: string
          state?: string | null
          updated_at?: string
          updated_by?: string | null
          ward?: string | null
          year?: number
        }
        Update: {
          amount?: number
          campaign_type?: string | null
          community_snapshot?: Json | null
          created_at?: string
          created_by?: string
          flhf?: string | null
          id?: string
          jrsm_target?: number | null
          lga?: string
          medicine_name?: string | null
          notes?: string | null
          project_id?: string
          state?: string | null
          updated_at?: string
          updated_by?: string | null
          ward?: string | null
          year?: number
        }
        Relationships: []
      }
      microplan_missing_communities: {
        Row: {
          community_name: string
          created_at: string
          flagged_by: string | null
          flhf_name: string | null
          id: string
          lga: string
          note: string | null
          project_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          settlement_name: string | null
          source: string
          state: string
          status: string
          updated_at: string
          ward: string
        }
        ComputedFields: never
        Insert: {
          community_name: string
          created_at?: string
          flagged_by?: string | null
          flhf_name?: string | null
          id?: string
          lga: string
          note?: string | null
          project_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          settlement_name?: string | null
          source?: string
          state: string
          status?: string
          updated_at?: string
          ward: string
        }
        Update: {
          community_name?: string
          created_at?: string
          flagged_by?: string | null
          flhf_name?: string | null
          id?: string
          lga?: string
          note?: string | null
          project_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          settlement_name?: string | null
          source?: string
          state?: string
          status?: string
          updated_at?: string
          ward?: string
        }
        Relationships: []
      }
      microplan_project_exclusions: {
        Row: {
          created_at: string
          excluded_by: string
          id: string
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          excluded_by: string
          id?: string
          project_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          excluded_by?: string
          id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "microplan_project_exclusions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      microplan_project_grants: {
        Row: {
          created_at: string
          granted_by: string
          id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by: string
          id?: string
          project_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "microplan_project_grants_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      microplan_project_roles: {
        Row: {
          created_at: string
          granted_by: string
          id: string
          project_id: string
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by: string
          id?: string
          project_id: string
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          id?: string
          project_id?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "microplan_project_roles_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      microplan_project_settings: {
        Row: {
          created_at: string
          project_key: string
          setting_key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          project_key: string
          setting_key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          created_at?: string
          project_key?: string
          setting_key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      microplan_reconciliation: {
        Row: {
          administered_quantity: number | null
          allocated_quantity: number | null
          community_name: string | null
          created_at: string
          discrepancy_notes: string | null
          flhf_name: string | null
          id: string
          idempotency_key: string
          kobo_form_uid: string | null
          lga: string | null
          medicine_name: string | null
          microplan_entry_id: string | null
          override_quantity: number | null
          override_reason: string | null
          payload: Json | null
          project_id: string | null
          received_quantity: number | null
          returned_quantity: number | null
          settlement_name: string | null
          state: string | null
          submitted_at: string | null
          submitted_by: string | null
          updated_at: string
          ward: string | null
          wasted_quantity: number | null
        }
        ComputedFields: never
        Insert: {
          administered_quantity?: number | null
          allocated_quantity?: number | null
          community_name?: string | null
          created_at?: string
          discrepancy_notes?: string | null
          flhf_name?: string | null
          id?: string
          idempotency_key: string
          kobo_form_uid?: string | null
          lga?: string | null
          medicine_name?: string | null
          microplan_entry_id?: string | null
          override_quantity?: number | null
          override_reason?: string | null
          payload?: Json | null
          project_id?: string | null
          received_quantity?: number | null
          returned_quantity?: number | null
          settlement_name?: string | null
          state?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
          ward?: string | null
          wasted_quantity?: number | null
        }
        Update: {
          administered_quantity?: number | null
          allocated_quantity?: number | null
          community_name?: string | null
          created_at?: string
          discrepancy_notes?: string | null
          flhf_name?: string | null
          id?: string
          idempotency_key?: string
          kobo_form_uid?: string | null
          lga?: string | null
          medicine_name?: string | null
          microplan_entry_id?: string | null
          override_quantity?: number | null
          override_reason?: string | null
          payload?: Json | null
          project_id?: string | null
          received_quantity?: number | null
          returned_quantity?: number | null
          settlement_name?: string | null
          state?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
          ward?: string | null
          wasted_quantity?: number | null
        }
        Relationships: []
      }
      microplan_workspace_locks: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          project_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          project_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          project_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "microplan_workspace_locks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      microplan_xlsform_versions: {
        Row: {
          changelog: string
          choices_row_count: number
          created_at: string
          created_by: string | null
          created_by_email: string | null
          id: string
          is_active: boolean
          kobo_asset_uid: string | null
          kobo_deployed_at: string | null
          kobo_server_url: string | null
          kobo_upload_response: Json | null
          kobo_version_id: string | null
          notes: string | null
          sha256: string | null
          size_bytes: number
          survey_row_count: number
          updated_at: string
          validation_report: NonNullable<Json>
          version_number: number
          xlsx_base64: string
        }
        ComputedFields: never
        Insert: {
          changelog?: string
          choices_row_count?: number
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          id?: string
          is_active?: boolean
          kobo_asset_uid?: string | null
          kobo_deployed_at?: string | null
          kobo_server_url?: string | null
          kobo_upload_response?: Json | null
          kobo_version_id?: string | null
          notes?: string | null
          sha256?: string | null
          size_bytes?: number
          survey_row_count?: number
          updated_at?: string
          validation_report?: NonNullable<Json>
          version_number: number
          xlsx_base64: string
        }
        Update: {
          changelog?: string
          choices_row_count?: number
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          id?: string
          is_active?: boolean
          kobo_asset_uid?: string | null
          kobo_deployed_at?: string | null
          kobo_server_url?: string | null
          kobo_upload_response?: Json | null
          kobo_version_id?: string | null
          notes?: string | null
          sha256?: string | null
          size_bytes?: number
          survey_row_count?: number
          updated_at?: string
          validation_report?: NonNullable<Json>
          version_number?: number
          xlsx_base64?: string
        }
        Relationships: []
      }
      mmdp_cdd_points: {
        Row: {
          awarded_on: string
          case_id: string
          cdd_id: string
          created_at: string
          id: string
          points: number
          project_id: string
          reason: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          awarded_on?: string
          case_id: string
          cdd_id: string
          created_at?: string
          id?: string
          points?: number
          project_id: string
          reason: string
          updated_at?: string
        }
        Update: {
          awarded_on?: string
          case_id?: string
          cdd_id?: string
          created_at?: string
          id?: string
          points?: number
          project_id?: string
          reason?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mmdp_cdd_points_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "mmdp_potential_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mmdp_cdd_points_cdd_id_fkey"
            columns: ["cdd_id"]
            isOneToOne: false
            referencedRelation: "mmdp_cdds"
            referencedColumns: ["id"]
          },
        ]
      }
      mmdp_cdds: {
        Row: {
          cdd_code: string | null
          community: string | null
          created_at: string
          created_by: string
          facility_id: string
          full_name: string
          id: string
          is_active: boolean
          lga: string | null
          module_id: string | null
          notes: string | null
          phone: string | null
          project_id: string
          sex: string | null
          state: string | null
          supervisor_name: string | null
          trained_on: string | null
          training_status: string
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          cdd_code?: string | null
          community?: string | null
          created_at?: string
          created_by?: string
          facility_id: string
          full_name: string
          id?: string
          is_active?: boolean
          lga?: string | null
          module_id?: string | null
          notes?: string | null
          phone?: string | null
          project_id: string
          sex?: string | null
          state?: string | null
          supervisor_name?: string | null
          trained_on?: string | null
          training_status?: string
          updated_at?: string
          ward?: string | null
        }
        Update: {
          cdd_code?: string | null
          community?: string | null
          created_at?: string
          created_by?: string
          facility_id?: string
          full_name?: string
          id?: string
          is_active?: boolean
          lga?: string | null
          module_id?: string | null
          notes?: string | null
          phone?: string | null
          project_id?: string
          sex?: string | null
          state?: string | null
          supervisor_name?: string | null
          trained_on?: string | null
          training_status?: string
          updated_at?: string
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mmdp_cdds_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      mmdp_potential_cases: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          acute_attacks_last_year: number | null
          address: string | null
          affected_side: string | null
          age: number | null
          analysis: NonNullable<Json>
          beneficiary_id: string | null
          cdd_id: string | null
          clinical_criteria: NonNullable<Json>
          clinician_notes: string | null
          community: string | null
          condition: string
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_condition: string | null
          confirmed_stage: number | null
          confirmed_stage_label: string | null
          created_at: string
          created_by: string
          diagnosis: NonNullable<Json>
          duration_years: number | null
          facility_id: string
          full_name: string
          id: string
          latitude: number | null
          lga: string | null
          longitude: number | null
          measurements: NonNullable<Json>
          module_id: string | null
          notes: string | null
          phone: string | null
          photos: NonNullable<Json>
          project_id: string
          referral_summary: string | null
          referral_urgency: string | null
          referred_at: string | null
          referred_to_facility_id: string | null
          rejection_reason: string | null
          search_date: string
          sex: string | null
          state: string | null
          status: string
          submission_uuid: string | null
          symptoms: NonNullable<Json>
          treatment: NonNullable<Json>
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          acute_attacks_last_year?: number | null
          address?: string | null
          affected_side?: string | null
          age?: number | null
          analysis?: NonNullable<Json>
          beneficiary_id?: string | null
          cdd_id?: string | null
          clinical_criteria?: NonNullable<Json>
          clinician_notes?: string | null
          community?: string | null
          condition?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_condition?: string | null
          confirmed_stage?: number | null
          confirmed_stage_label?: string | null
          created_at?: string
          created_by?: string
          diagnosis?: NonNullable<Json>
          duration_years?: number | null
          facility_id: string
          full_name: string
          id?: string
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          measurements?: NonNullable<Json>
          module_id?: string | null
          notes?: string | null
          phone?: string | null
          photos?: NonNullable<Json>
          project_id: string
          referral_summary?: string | null
          referral_urgency?: string | null
          referred_at?: string | null
          referred_to_facility_id?: string | null
          rejection_reason?: string | null
          search_date?: string
          sex?: string | null
          state?: string | null
          status?: string
          submission_uuid?: string | null
          symptoms?: NonNullable<Json>
          treatment?: NonNullable<Json>
          updated_at?: string
          ward?: string | null
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          acute_attacks_last_year?: number | null
          address?: string | null
          affected_side?: string | null
          age?: number | null
          analysis?: NonNullable<Json>
          beneficiary_id?: string | null
          cdd_id?: string | null
          clinical_criteria?: NonNullable<Json>
          clinician_notes?: string | null
          community?: string | null
          condition?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_condition?: string | null
          confirmed_stage?: number | null
          confirmed_stage_label?: string | null
          created_at?: string
          created_by?: string
          diagnosis?: NonNullable<Json>
          duration_years?: number | null
          facility_id?: string
          full_name?: string
          id?: string
          latitude?: number | null
          lga?: string | null
          longitude?: number | null
          measurements?: NonNullable<Json>
          module_id?: string | null
          notes?: string | null
          phone?: string | null
          photos?: NonNullable<Json>
          project_id?: string
          referral_summary?: string | null
          referral_urgency?: string | null
          referred_at?: string | null
          referred_to_facility_id?: string | null
          rejection_reason?: string | null
          search_date?: string
          sex?: string | null
          state?: string | null
          status?: string
          submission_uuid?: string | null
          symptoms?: NonNullable<Json>
          treatment?: NonNullable<Json>
          updated_at?: string
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mmdp_potential_cases_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mmdp_potential_cases_cdd_id_fkey"
            columns: ["cdd_id"]
            isOneToOne: false
            referencedRelation: "mmdp_cdds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mmdp_potential_cases_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mmdp_potential_cases_referred_to_facility_id_fkey"
            columns: ["referred_to_facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      mobile_form_pictures: {
        Row: {
          created_at: string
          entry_id: string
          id: string
          image: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id: string
          id: string
          image: string
          user_id?: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          id?: string
          image?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          category: string
          created_at: string
          id: string
          message: string
          read: boolean
          related_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          id?: string
          message: string
          read?: boolean
          related_id?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          message?: string
          read?: boolean
          related_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      ntd_assessments: {
        Row: {
          answers: NonNullable<Json>
          beneficiary_age: string | null
          beneficiary_name: string
          beneficiary_phone: string | null
          beneficiary_sex: string | null
          community: string | null
          confidence_score: number | null
          created_at: string
          id: string
          lga: string | null
          notes: string | null
          protocol_id: string
          protocol_name: string
          referral_action: string | null
          referral_urgency: string | null
          state: string | null
          suggested_stage: string | null
          user_id: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          beneficiary_age?: string | null
          beneficiary_name: string
          beneficiary_phone?: string | null
          beneficiary_sex?: string | null
          community?: string | null
          confidence_score?: number | null
          created_at?: string
          id?: string
          lga?: string | null
          notes?: string | null
          protocol_id: string
          protocol_name: string
          referral_action?: string | null
          referral_urgency?: string | null
          state?: string | null
          suggested_stage?: string | null
          user_id: string
          ward?: string | null
        }
        Update: {
          answers?: NonNullable<Json>
          beneficiary_age?: string | null
          beneficiary_name?: string
          beneficiary_phone?: string | null
          beneficiary_sex?: string | null
          community?: string | null
          confidence_score?: number | null
          created_at?: string
          id?: string
          lga?: string | null
          notes?: string | null
          protocol_id?: string
          protocol_name?: string
          referral_action?: string | null
          referral_urgency?: string | null
          state?: string | null
          suggested_stage?: string | null
          user_id?: string
          ward?: string | null
        }
        Relationships: []
      }
      ntd_morbidity_records: {
        Row: {
          acute_attacks_last_year: number | null
          affected_side: string | null
          beneficiary_id: string | null
          condition: string
          created_at: string
          created_by: string | null
          household_id: string | null
          id: string
          limb_circumference_cm: number | null
          member_id: string | null
          module_id: string | null
          next_review_date: string | null
          notes: string | null
          project_id: string
          recorded_on: string
          self_care_kit_issued: boolean
          self_care_trained: boolean
          stage: string | null
          surgery_date: string | null
          surgery_status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acute_attacks_last_year?: number | null
          affected_side?: string | null
          beneficiary_id?: string | null
          condition: string
          created_at?: string
          created_by?: string | null
          household_id?: string | null
          id?: string
          limb_circumference_cm?: number | null
          member_id?: string | null
          module_id?: string | null
          next_review_date?: string | null
          notes?: string | null
          project_id: string
          recorded_on?: string
          self_care_kit_issued?: boolean
          self_care_trained?: boolean
          stage?: string | null
          surgery_date?: string | null
          surgery_status?: string | null
          updated_at?: string
        }
        Update: {
          acute_attacks_last_year?: number | null
          affected_side?: string | null
          beneficiary_id?: string | null
          condition?: string
          created_at?: string
          created_by?: string | null
          household_id?: string | null
          id?: string
          limb_circumference_cm?: number | null
          member_id?: string | null
          module_id?: string | null
          next_review_date?: string | null
          notes?: string | null
          project_id?: string
          recorded_on?: string
          self_care_kit_issued?: boolean
          self_care_trained?: boolean
          stage?: string | null
          surgery_date?: string | null
          surgery_status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ntd_morbidity_records_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ntd_morbidity_records_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "beneficiary_households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ntd_morbidity_records_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_state_nonces: {
        Row: {
          created_at: string
          expires_at: string
          nonce: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          nonce: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          nonce?: string
          user_id?: string
        }
        Relationships: []
      }
      office_form_approvers: {
        Row: {
          approver_role: string
          assigned_by: string | null
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approver_role: string
          assigned_by?: string | null
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          approver_role?: string
          assigned_by?: string | null
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      office_form_submissions: {
        Row: {
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          approved_items: Json | null
          approver_action: string | null
          approver_notes: string | null
          attachments: Json | null
          created_at: string
          data: NonNullable<Json>
          form_code: string
          id: string
          next_step: string | null
          project_id: string | null
          reference_code: string | null
          status: string
          submitted_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          approved_items?: Json | null
          approver_action?: string | null
          approver_notes?: string | null
          attachments?: Json | null
          created_at?: string
          data?: NonNullable<Json>
          form_code: string
          id?: string
          next_step?: string | null
          project_id?: string | null
          reference_code?: string | null
          status?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          approved_items?: Json | null
          approver_action?: string | null
          approver_notes?: string | null
          attachments?: Json | null
          created_at?: string
          data?: NonNullable<Json>
          form_code?: string
          id?: string
          next_step?: string | null
          project_id?: string | null
          reference_code?: string | null
          status?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "office_form_submissions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      offline_auth_audit: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          device_id: string | null
          email: string | null
          event_type: string
          id: string
          occurred_at: string
          success: boolean | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          device_id?: string | null
          email?: string | null
          event_type: string
          id?: string
          occurred_at?: string
          success?: boolean | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          device_id?: string | null
          email?: string | null
          event_type?: string
          id?: string
          occurred_at?: string
          success?: boolean | null
          user_id?: string | null
        }
        Relationships: []
      }
      owner_deleted_records: {
        Row: {
          deleted_at: string
          deleted_by: string | null
          id: string
          label: string | null
          record_id: string
          restored_at: string | null
          snapshot: NonNullable<Json>
          source_table: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          deleted_by?: string | null
          id?: string
          label?: string | null
          record_id: string
          restored_at?: string | null
          snapshot: NonNullable<Json>
          source_table: string
        }
        Update: {
          deleted_at?: string
          deleted_by?: string | null
          id?: string
          label?: string | null
          record_id?: string
          restored_at?: string | null
          snapshot?: NonNullable<Json>
          source_table?: string
        }
        Relationships: []
      }
      owner_emails: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      patient_referrals: {
        Row: {
          accepted_by: string | null
          clinical_summary: string | null
          created_at: string
          from_facility_id: string | null
          id: string
          patient_id: string
          patient_name: string | null
          project_id: string | null
          reason: string
          referred_by: string | null
          resolved_at: string | null
          status: Database["public"]["Enums"]["referral_status"]
          to_facility_id: string
          updated_at: string
          urgency: string
        }
        ComputedFields: never
        Insert: {
          accepted_by?: string | null
          clinical_summary?: string | null
          created_at?: string
          from_facility_id?: string | null
          id?: string
          patient_id: string
          patient_name?: string | null
          project_id?: string | null
          reason: string
          referred_by?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["referral_status"]
          to_facility_id: string
          updated_at?: string
          urgency?: string
        }
        Update: {
          accepted_by?: string | null
          clinical_summary?: string | null
          created_at?: string
          from_facility_id?: string | null
          id?: string
          patient_id?: string
          patient_name?: string | null
          project_id?: string | null
          reason?: string
          referred_by?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["referral_status"]
          to_facility_id?: string
          updated_at?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_referrals_from_facility_id_fkey"
            columns: ["from_facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_referrals_to_facility_id_fkey"
            columns: ["to_facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          alternate_email: string | null
          alternate_phone: string | null
          approval_status: string
          avatar_url: string | null
          created_at: string
          current_version: string | null
          designation: Database["public"]["Enums"]["user_designation"]
          device_info: Json | null
          device_phone_number: string | null
          email: string
          first_name: string
          has_quiz_access: boolean
          has_seen_tour: boolean
          id: string
          is_active: boolean
          is_co_owner: boolean
          is_owner: boolean
          last_device_type: string | null
          last_ip_address: string | null
          last_name: string
          last_seen_at: string | null
          lga: string | null
          location_tracking_enabled: boolean
          notification_preferences: Json | null
          other_designation: string | null
          phone_number: string | null
          state: string | null
          updated_at: string
          user_id: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          alternate_email?: string | null
          alternate_phone?: string | null
          approval_status?: string
          avatar_url?: string | null
          created_at?: string
          current_version?: string | null
          designation?: Database["public"]["Enums"]["user_designation"]
          device_info?: Json | null
          device_phone_number?: string | null
          email: string
          first_name: string
          has_quiz_access?: boolean
          has_seen_tour?: boolean
          id?: string
          is_active?: boolean
          is_co_owner?: boolean
          is_owner?: boolean
          last_device_type?: string | null
          last_ip_address?: string | null
          last_name: string
          last_seen_at?: string | null
          lga?: string | null
          location_tracking_enabled?: boolean
          notification_preferences?: Json | null
          other_designation?: string | null
          phone_number?: string | null
          state?: string | null
          updated_at?: string
          user_id: string
          ward?: string | null
        }
        Update: {
          alternate_email?: string | null
          alternate_phone?: string | null
          approval_status?: string
          avatar_url?: string | null
          created_at?: string
          current_version?: string | null
          designation?: Database["public"]["Enums"]["user_designation"]
          device_info?: Json | null
          device_phone_number?: string | null
          email?: string
          first_name?: string
          has_quiz_access?: boolean
          has_seen_tour?: boolean
          id?: string
          is_active?: boolean
          is_co_owner?: boolean
          is_owner?: boolean
          last_device_type?: string | null
          last_ip_address?: string | null
          last_name?: string
          last_seen_at?: string | null
          lga?: string | null
          location_tracking_enabled?: boolean
          notification_preferences?: Json | null
          other_designation?: string | null
          phone_number?: string | null
          state?: string | null
          updated_at?: string
          user_id?: string
          ward?: string | null
        }
        Relationships: []
      }
      programme_logframes: {
        Row: {
          data: NonNullable<Json>
          project_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          project_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          data?: NonNullable<Json>
          project_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      programme_modules: {
        Row: {
          case_seq: number
          config: NonNullable<Json>
          created_at: string
          created_by: string
          description: string | null
          id: string
          is_active: boolean
          is_template: boolean
          name: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          case_seq?: number
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_template?: boolean
          name: string
          project_id: string
          updated_at?: string
        }
        Update: {
          case_seq?: number
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_template?: boolean
          name?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "programme_modules_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      programme_report_entries: {
        Row: {
          disaggregation: NonNullable<Json>
          id: string
          indicator_code: string
          over_target_comment: string | null
          report_id: string
          risk: string | null
          value: number | null
        }
        ComputedFields: never
        Insert: {
          disaggregation?: NonNullable<Json>
          id?: string
          indicator_code: string
          over_target_comment?: string | null
          report_id: string
          risk?: string | null
          value?: number | null
        }
        Update: {
          disaggregation?: NonNullable<Json>
          id?: string
          indicator_code?: string
          over_target_comment?: string | null
          report_id?: string
          risk?: string | null
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "programme_report_entries_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "programme_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      programme_report_officers: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          is_reviewer: boolean
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          is_reviewer?: boolean
          project_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          is_reviewer?: boolean
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "programme_report_officers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "programme_report_officers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      programme_reports: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          period_label: string
          project_id: string
          report_year: number
          resolution_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          period_label: string
          project_id: string
          report_year?: number
          resolution_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          period_label?: string
          project_id?: string
          report_year?: number
          resolution_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "programme_reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      programme_team_members: {
        Row: {
          created_at: string
          created_by: string | null
          designation: string | null
          email: string | null
          facility_id: string | null
          full_name: string
          id: string
          is_active: boolean
          lga: string | null
          module_id: string | null
          notes: string | null
          organisation: string | null
          permissions: NonNullable<Json>
          phone: string | null
          project_id: string
          state: string | null
          team_type: string
          unit: string | null
          updated_at: string
          user_id: string | null
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          designation?: string | null
          email?: string | null
          facility_id?: string | null
          full_name: string
          id?: string
          is_active?: boolean
          lga?: string | null
          module_id?: string | null
          notes?: string | null
          organisation?: string | null
          permissions?: NonNullable<Json>
          phone?: string | null
          project_id: string
          state?: string | null
          team_type?: string
          unit?: string | null
          updated_at?: string
          user_id?: string | null
          ward?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          designation?: string | null
          email?: string | null
          facility_id?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          lga?: string | null
          module_id?: string | null
          notes?: string | null
          organisation?: string | null
          permissions?: NonNullable<Json>
          phone?: string | null
          project_id?: string
          state?: string | null
          team_type?: string
          unit?: string | null
          updated_at?: string
          user_id?: string | null
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "programme_team_members_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "programme_team_members_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "programme_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      project_access_configs: {
        Row: {
          allow_cases: boolean
          allow_forms: boolean
          allow_microplanning: boolean
          allow_seeclear: boolean
          code_hash: string
          collector_user_id: string | null
          created_at: string
          created_by: string | null
          enabled: boolean
          expires_at: string | null
          id: string
          join_code: string
          pin_hash: string | null
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_cases?: boolean
          allow_forms?: boolean
          allow_microplanning?: boolean
          allow_seeclear?: boolean
          code_hash: string
          collector_user_id?: string | null
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          expires_at?: string | null
          id?: string
          join_code: string
          pin_hash?: string | null
          project_id: string
          updated_at?: string
        }
        Update: {
          allow_cases?: boolean
          allow_forms?: boolean
          allow_microplanning?: boolean
          allow_seeclear?: boolean
          code_hash?: string
          collector_user_id?: string | null
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          expires_at?: string | null
          id?: string
          join_code?: string
          pin_hash?: string | null
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_access_configs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_access_profiles: {
        Row: {
          permissions: NonNullable<Json>
          project_id: string
          role_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          permissions?: NonNullable<Json>
          project_id: string
          role_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          permissions?: NonNullable<Json>
          project_id?: string
          role_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_access_profiles_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_custom_outcomes: {
        Row: {
          action: string
          component_key: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          component_key: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          project_id: string
        }
        Update: {
          action?: string
          component_key?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_custom_outcomes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_custom_services: {
        Row: {
          component_key: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          component_key: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          project_id: string
        }
        Update: {
          component_key?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_custom_services_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_devices: {
        Row: {
          created_at: string
          device_id: string
          enrolled_at: string
          id: string
          label: string
          last_seen_at: string | null
          project_id: string
          records_sent: number
          revoked: boolean
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          enrolled_at?: string
          id?: string
          label: string
          last_seen_at?: string | null
          project_id: string
          records_sent?: number
          revoked?: boolean
          token_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          device_id?: string
          enrolled_at?: string
          id?: string
          label?: string
          last_seen_at?: string | null
          project_id?: string
          records_sent?: number
          revoked?: boolean
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_devices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_enroll_attempts: {
        Row: {
          created_at: string
          id: string
          ip: string | null
          join_code: string | null
          reason: string | null
          success: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip?: string | null
          join_code?: string | null
          reason?: string | null
          success?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          ip?: string | null
          join_code?: string | null
          reason?: string | null
          success?: boolean
        }
        Relationships: []
      }
      project_feedback: {
        Row: {
          category: string
          community: string | null
          consent_given: boolean
          created_at: string
          id: string
          is_anonymous: boolean
          lga: string | null
          message: string
          preferred_contact: string | null
          project_id: string
          reference: string
          reporter_email: string | null
          reporter_name: string | null
          reporter_phone: string | null
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          state: string | null
          status: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          community?: string | null
          consent_given?: boolean
          created_at?: string
          id?: string
          is_anonymous?: boolean
          lga?: string | null
          message: string
          preferred_contact?: string | null
          project_id: string
          reference: string
          reporter_email?: string | null
          reporter_name?: string | null
          reporter_phone?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          state?: string | null
          status?: string
          ward?: string | null
        }
        Update: {
          category?: string
          community?: string | null
          consent_given?: boolean
          created_at?: string
          id?: string
          is_anonymous?: boolean
          lga?: string | null
          message?: string
          preferred_contact?: string | null
          project_id?: string
          reference?: string
          reporter_email?: string | null
          reporter_name?: string | null
          reporter_phone?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          state?: string | null
          status?: string
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_feedback_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_mhgap_drugs: {
        Row: {
          created_at: string
          drug_class: string
          drug_name: string
          id: string
          project_id: string
          registered_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drug_class?: string
          drug_name: string
          id?: string
          project_id: string
          registered_by?: string | null
        }
        Update: {
          created_at?: string
          drug_class?: string
          drug_name?: string
          id?: string
          project_id?: string
          registered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_mhgap_drugs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          end_date: string | null
          id: string
          looker_dashboard_url: string | null
          name: string
          records_only: boolean
          scope_lgas: string[]
          scope_states: string[]
          scope_wards: string[]
          start_date: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          end_date?: string | null
          id?: string
          looker_dashboard_url?: string | null
          name: string
          records_only?: boolean
          scope_lgas?: string[]
          scope_states?: string[]
          scope_wards?: string[]
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          end_date?: string | null
          id?: string
          looker_dashboard_url?: string | null
          name?: string
          records_only?: boolean
          scope_lgas?: string[]
          scope_states?: string[]
          scope_wards?: string[]
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      proximity_conversations: {
        Row: {
          archived_by_a: boolean
          archived_by_b: boolean
          created_at: string
          deleted_by_a: boolean
          deleted_by_b: boolean
          ended_by: string | null
          id: string
          status: string
          updated_at: string
          user_a: string
          user_b: string
        }
        ComputedFields: never
        Insert: {
          archived_by_a?: boolean
          archived_by_b?: boolean
          created_at?: string
          deleted_by_a?: boolean
          deleted_by_b?: boolean
          ended_by?: string | null
          id?: string
          status?: string
          updated_at?: string
          user_a: string
          user_b: string
        }
        Update: {
          archived_by_a?: boolean
          archived_by_b?: boolean
          created_at?: string
          deleted_by_a?: boolean
          deleted_by_b?: boolean
          ended_by?: string | null
          id?: string
          status?: string
          updated_at?: string
          user_a?: string
          user_b?: string
        }
        Relationships: []
      }
      proximity_event_rsvps: {
        Row: {
          created_at: string
          id: string
          message_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proximity_event_rsvps_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "proximity_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      proximity_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proximity_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "proximity_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      proximity_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          delivered_at: string | null
          id: string
          message_type: string
          read_at: string | null
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          delivered_at?: string | null
          id?: string
          message_type?: string
          read_at?: string | null
          recipient_id: string
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          delivered_at?: string | null
          id?: string
          message_type?: string
          read_at?: string | null
          recipient_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proximity_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "proximity_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      proximity_poll_votes: {
        Row: {
          created_at: string
          id: string
          message_id: string
          option_index: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          option_index: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          option_index?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proximity_poll_votes_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "proximity_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      proximity_presence: {
        Row: {
          display_name: string
          enabled: boolean
          lat: number | null
          lng: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          display_name?: string
          enabled?: boolean
          lat?: number | null
          lng?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          display_name?: string
          enabled?: boolean
          lat?: number | null
          lng?: number | null
          updated_at?: string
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
          updated_at: string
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
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      quiz_analytics_access: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          quiz_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          quiz_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          quiz_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_analytics_access_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_archived_attempts: {
        Row: {
          answers: Json | null
          archived_at: string
          archived_by: string
          attempt_type: string
          completed_at: string | null
          id: string
          original_attempt_id: string | null
          original_created_at: string | null
          percentage: number | null
          quiz_id: string
          score: number | null
          started_at: string | null
          total_points: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: Json | null
          archived_at?: string
          archived_by: string
          attempt_type: string
          completed_at?: string | null
          id?: string
          original_attempt_id?: string | null
          original_created_at?: string | null
          percentage?: number | null
          quiz_id: string
          score?: number | null
          started_at?: string | null
          total_points?: number | null
          user_id: string
        }
        Update: {
          answers?: Json | null
          archived_at?: string
          archived_by?: string
          attempt_type?: string
          completed_at?: string | null
          id?: string
          original_attempt_id?: string | null
          original_created_at?: string | null
          percentage?: number | null
          quiz_id?: string
          score?: number | null
          started_at?: string | null
          total_points?: number | null
          user_id?: string
        }
        Relationships: []
      }
      quiz_attempts: {
        Row: {
          answers: NonNullable<Json>
          attempt_type: string
          completed_at: string | null
          created_at: string | null
          device_key: string | null
          id: string
          participant_name: string | null
          percentage: number
          project_id: string | null
          quiz_id: string
          score: number
          started_at: string | null
          total_points: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          attempt_type?: string
          completed_at?: string | null
          created_at?: string | null
          device_key?: string | null
          id?: string
          participant_name?: string | null
          percentage?: number
          project_id?: string | null
          quiz_id: string
          score?: number
          started_at?: string | null
          total_points?: number
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          attempt_type?: string
          completed_at?: string | null
          created_at?: string | null
          device_key?: string | null
          id?: string
          participant_name?: string | null
          percentage?: number
          project_id?: string | null
          quiz_id?: string
          score?: number
          started_at?: string | null
          total_points?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_certificate_contacts: {
        Row: {
          confirmed_by: string
          email: string
          id: string
          participant_identity: string
          purpose: string
          quiz_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmed_by: string
          email: string
          id?: string
          participant_identity: string
          purpose?: string
          quiz_id: string
          updated_at?: string
        }
        Update: {
          confirmed_by?: string
          email?: string
          id?: string
          participant_identity?: string
          purpose?: string
          quiz_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_certificate_contacts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_certificate_settings: {
        Row: {
          assessment_type: string
          layout: Json | null
          quiz_id: string
          template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_type?: string
          layout?: Json | null
          quiz_id: string
          template_id: string
          updated_at?: string
        }
        Update: {
          assessment_type?: string
          layout?: Json | null
          quiz_id?: string
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_certificate_settings_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: true
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_certificate_settings_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "quiz_certificate_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_certificate_templates: {
        Row: {
          created_at: string
          created_by: string
          id: string
          layout: NonNullable<Json>
          mime_type: string
          name: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          layout?: NonNullable<Json>
          mime_type: string
          name: string
          storage_path: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          layout?: NonNullable<Json>
          mime_type?: string
          name?: string
          storage_path?: string
        }
        Relationships: []
      }
      quiz_copy_audit: {
        Row: {
          copied_by: string
          copied_by_email: string | null
          created_at: string
          id: string
          new_quiz_id: string | null
          source_project_id: string | null
          source_quiz_id: string
          source_quiz_title: string | null
          target_project_id: string
          target_project_name: string | null
        }
        ComputedFields: never
        Insert: {
          copied_by: string
          copied_by_email?: string | null
          created_at?: string
          id?: string
          new_quiz_id?: string | null
          source_project_id?: string | null
          source_quiz_id: string
          source_quiz_title?: string | null
          target_project_id: string
          target_project_name?: string | null
        }
        Update: {
          copied_by?: string
          copied_by_email?: string | null
          created_at?: string
          id?: string
          new_quiz_id?: string | null
          source_project_id?: string | null
          source_quiz_id?: string
          source_quiz_title?: string | null
          target_project_id?: string
          target_project_name?: string | null
        }
        Relationships: []
      }
      quiz_external_responses: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          id: string
          participant_key: string
          response_id: string
          schema_hash: string | null
          submitted_at: string
          sync_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          created_at?: string
          id?: string
          participant_key: string
          response_id: string
          schema_hash?: string | null
          submitted_at: string
          sync_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          id?: string
          participant_key?: string
          response_id?: string
          schema_hash?: string | null
          submitted_at?: string
          sync_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_external_responses_sync_id_fkey"
            columns: ["sync_id"]
            isOneToOne: false
            referencedRelation: "quiz_external_syncs"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_external_results: {
        Row: {
          assessment_type: string
          cohort: string | null
          designation: string | null
          id: string
          imported_by: string
          lga: string | null
          participant_key: string
          participant_name: string
          percentage: number
          quiz_id: string
          state: string | null
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_type: string
          cohort?: string | null
          designation?: string | null
          id?: string
          imported_by: string
          lga?: string | null
          participant_key: string
          participant_name: string
          percentage: number
          quiz_id: string
          state?: string | null
          submitted_at: string
        }
        Update: {
          assessment_type?: string
          cohort?: string | null
          designation?: string | null
          id?: string
          imported_by?: string
          lga?: string | null
          participant_key?: string
          participant_name?: string
          percentage?: number
          quiz_id?: string
          state?: string | null
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_external_results_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_external_syncs: {
        Row: {
          assessment_type: string
          created_at: string
          cursor_at: string | null
          enabled: boolean
          form_id: string
          id: string
          imported_count: number
          last_error: string | null
          last_sync_at: string | null
          lease_until: string | null
          mapping: NonNullable<Json>
          owner_id: string
          page_token: string | null
          provider: string
          quiz_id: string
          schema_hash: string | null
          schema_json: Json | null
          secret_hash: string | null
        }
        ComputedFields: never
        Insert: {
          assessment_type: string
          created_at?: string
          cursor_at?: string | null
          enabled?: boolean
          form_id: string
          id?: string
          imported_count?: number
          last_error?: string | null
          last_sync_at?: string | null
          lease_until?: string | null
          mapping?: NonNullable<Json>
          owner_id: string
          page_token?: string | null
          provider: string
          quiz_id: string
          schema_hash?: string | null
          schema_json?: Json | null
          secret_hash?: string | null
        }
        Update: {
          assessment_type?: string
          created_at?: string
          cursor_at?: string | null
          enabled?: boolean
          form_id?: string
          id?: string
          imported_count?: number
          last_error?: string | null
          last_sync_at?: string | null
          lease_until?: string | null
          mapping?: NonNullable<Json>
          owner_id?: string
          page_token?: string | null
          provider?: string
          quiz_id?: string
          schema_hash?: string | null
          schema_json?: Json | null
          secret_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_external_syncs_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_kobo_archived_submissions: {
        Row: {
          answers: NonNullable<Json>
          archived_at: string
          archived_by: string | null
          assessment_type: string | null
          band: string | null
          id: string
          intervention_group: string | null
          kobo_submission_id: string | null
          max_score: number
          original_id: string | null
          participant_key: string | null
          participant_name: string | null
          per_question: NonNullable<Json>
          percentage: number
          quiz_id: string
          score: number
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          archived_at?: string
          archived_by?: string | null
          assessment_type?: string | null
          band?: string | null
          id?: string
          intervention_group?: string | null
          kobo_submission_id?: string | null
          max_score?: number
          original_id?: string | null
          participant_key?: string | null
          participant_name?: string | null
          per_question?: NonNullable<Json>
          percentage?: number
          quiz_id: string
          score?: number
          submitted_at?: string | null
        }
        Update: {
          answers?: NonNullable<Json>
          archived_at?: string
          archived_by?: string | null
          assessment_type?: string | null
          band?: string | null
          id?: string
          intervention_group?: string | null
          kobo_submission_id?: string | null
          max_score?: number
          original_id?: string | null
          participant_key?: string | null
          participant_name?: string | null
          per_question?: NonNullable<Json>
          percentage?: number
          quiz_id?: string
          score?: number
          submitted_at?: string | null
        }
        Relationships: []
      }
      quiz_kobo_configs: {
        Row: {
          api_token: string
          created_at: string
          created_by: string | null
          form_title: string | null
          form_uid: string
          has_api_token: boolean | null
          has_webhook_secret: boolean | null
          id: string
          identity_fields: NonNullable<Json>
          last_event_at: string | null
          last_sync_at: string | null
          question_config: NonNullable<Json>
          quiz_id: string
          server_url: string
          sync_mode: string
          updated_at: string
          webhook_secret: string
        }
        ComputedFields: never
        Insert: {
          api_token: string
          created_at?: string
          created_by?: string | null
          form_title?: string | null
          form_uid: string
          has_api_token?: never
          has_webhook_secret?: never
          id?: string
          identity_fields?: NonNullable<Json>
          last_event_at?: string | null
          last_sync_at?: string | null
          question_config?: NonNullable<Json>
          quiz_id: string
          server_url?: string
          sync_mode?: string
          updated_at?: string
          webhook_secret?: string
        }
        Update: {
          api_token?: string
          created_at?: string
          created_by?: string | null
          form_title?: string | null
          form_uid?: string
          has_api_token?: never
          has_webhook_secret?: never
          id?: string
          identity_fields?: NonNullable<Json>
          last_event_at?: string | null
          last_sync_at?: string | null
          question_config?: NonNullable<Json>
          quiz_id?: string
          server_url?: string
          sync_mode?: string
          updated_at?: string
          webhook_secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_kobo_configs_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: true
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_kobo_submissions: {
        Row: {
          answers: NonNullable<Json>
          assessment_type: string
          band: string
          config_id: string | null
          created_at: string
          id: string
          intervention_group: string | null
          kobo_submission_id: string
          kobo_uuid: string | null
          max_score: number
          participant_key: string
          participant_name: string
          per_question: NonNullable<Json>
          percentage: number
          quiz_id: string
          raw: NonNullable<Json>
          score: number
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          assessment_type?: string
          band?: string
          config_id?: string | null
          created_at?: string
          id?: string
          intervention_group?: string | null
          kobo_submission_id: string
          kobo_uuid?: string | null
          max_score?: number
          participant_key?: string
          participant_name?: string
          per_question?: NonNullable<Json>
          percentage?: number
          quiz_id: string
          raw?: NonNullable<Json>
          score?: number
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          answers?: NonNullable<Json>
          assessment_type?: string
          band?: string
          config_id?: string | null
          created_at?: string
          id?: string
          intervention_group?: string | null
          kobo_submission_id?: string
          kobo_uuid?: string | null
          max_score?: number
          participant_key?: string
          participant_name?: string
          per_question?: NonNullable<Json>
          percentage?: number
          quiz_id?: string
          raw?: NonNullable<Json>
          score?: number
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_kobo_submissions_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "quiz_kobo_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_kobo_submissions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions: {
        Row: {
          correct_answer: string
          created_at: string | null
          id: string
          options: NonNullable<Json>
          points: number | null
          question_text: string
          question_type: string
          quiz_id: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          correct_answer: string
          created_at?: string | null
          id?: string
          options?: NonNullable<Json>
          points?: number | null
          question_text: string
          question_type?: string
          quiz_id: string
          sort_order?: number | null
        }
        Update: {
          correct_answer?: string
          created_at?: string | null
          id?: string
          options?: NonNullable<Json>
          points?: number | null
          question_text?: string
          question_type?: string
          quiz_id?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_user_assignments: {
        Row: {
          assigned_by: string
          created_at: string
          id: string
          quiz_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by: string
          created_at?: string
          id?: string
          quiz_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string
          created_at?: string
          id?: string
          quiz_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_user_assignments_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quizzes: {
        Row: {
          created_at: string | null
          created_by: string
          description: string | null
          fail_message: string | null
          id: string
          is_published: boolean | null
          logframe_activity_code: string | null
          logframe_measure: string | null
          open_test_type: string | null
          participant_display_fields: string[]
          pass_message: string | null
          passing_score: number | null
          post_fail_message: string | null
          post_pass_message: string | null
          post_test_datetime: string | null
          post_test_delay_days: number
          pre_fail_message: string | null
          pre_pass_message: string | null
          project_id: string
          source_platform: string | null
          source_url: string | null
          time_limit_minutes: number | null
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by: string
          description?: string | null
          fail_message?: string | null
          id?: string
          is_published?: boolean | null
          logframe_activity_code?: string | null
          logframe_measure?: string | null
          open_test_type?: string | null
          participant_display_fields?: string[]
          pass_message?: string | null
          passing_score?: number | null
          post_fail_message?: string | null
          post_pass_message?: string | null
          post_test_datetime?: string | null
          post_test_delay_days?: number
          pre_fail_message?: string | null
          pre_pass_message?: string | null
          project_id: string
          source_platform?: string | null
          source_url?: string | null
          time_limit_minutes?: number | null
          title: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          description?: string | null
          fail_message?: string | null
          id?: string
          is_published?: boolean | null
          logframe_activity_code?: string | null
          logframe_measure?: string | null
          open_test_type?: string | null
          participant_display_fields?: string[]
          pass_message?: string | null
          passing_score?: number | null
          post_fail_message?: string | null
          post_pass_message?: string | null
          post_test_datetime?: string | null
          post_test_delay_days?: number
          pre_fail_message?: string | null
          pre_pass_message?: string | null
          project_id?: string
          source_platform?: string | null
          source_url?: string | null
          time_limit_minutes?: number | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quizzes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_locations: {
        Row: {
          created_at: string
          created_by: string
          entity_type: string
          id: string
          latitude: number | null
          lga: string | null
          local_ref: string | null
          longitude: number | null
          name: string
          parent_id: string | null
          project_id: string | null
          state: string | null
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          entity_type: string
          id?: string
          latitude?: number | null
          lga?: string | null
          local_ref?: string | null
          longitude?: number | null
          name: string
          parent_id?: string | null
          project_id?: string | null
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          entity_type?: string
          id?: string
          latitude?: number | null
          lga?: string | null
          local_ref?: string | null
          longitude?: number | null
          name?: string
          parent_id?: string | null
          project_id?: string | null
          state?: string | null
          updated_at?: string
          ward?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reference_locations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "reference_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_locations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_microplan_entries_enriched"
            referencedColumns: ["reference_location_id"]
          },
        ]
      }
      safeguarding_access_log: {
        Row: {
          action: string
          concern_id: string | null
          created_at: string
          id: string
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          concern_id?: string | null
          created_at?: string
          id?: string
          project_id: string
          user_id: string
        }
        Update: {
          action?: string
          concern_id?: string | null
          created_at?: string
          id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: []
      }
      safeguarding_case_keys: {
        Row: {
          concern_id: string
          created_at: string
          created_by: string | null
          id: string
          project_id: string
          recipient_id: string
          sealed_key: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          concern_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          project_id: string
          recipient_id: string
          sealed_key: NonNullable<Json>
        }
        Update: {
          concern_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          project_id?: string
          recipient_id?: string
          sealed_key?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "safeguarding_case_keys_concern_id_fkey"
            columns: ["concern_id"]
            isOneToOne: false
            referencedRelation: "safeguarding_concerns"
            referencedColumns: ["id"]
          },
        ]
      }
      safeguarding_concerns: {
        Row: {
          action_taken: string | null
          assigned_to: string | null
          beneficiary_id: string | null
          beneficiary_label: string | null
          categories: NonNullable<Json>
          closed_at: string | null
          concern_date: string
          consent_obtained: string | null
          created_at: string
          facility_id: string | null
          id: string
          immediate_action: string | null
          is_encrypted: boolean
          module_id: string | null
          narrative: string
          outcome: string | null
          project_id: string
          referral_made: NonNullable<Json>
          reported_by: string | null
          severity: string
          status: string
          updated_at: string
          vault_cipher: Json | null
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          assigned_to?: string | null
          beneficiary_id?: string | null
          beneficiary_label?: string | null
          categories?: NonNullable<Json>
          closed_at?: string | null
          concern_date?: string
          consent_obtained?: string | null
          created_at?: string
          facility_id?: string | null
          id?: string
          immediate_action?: string | null
          is_encrypted?: boolean
          module_id?: string | null
          narrative: string
          outcome?: string | null
          project_id: string
          referral_made?: NonNullable<Json>
          reported_by?: string | null
          severity?: string
          status?: string
          updated_at?: string
          vault_cipher?: Json | null
        }
        Update: {
          action_taken?: string | null
          assigned_to?: string | null
          beneficiary_id?: string | null
          beneficiary_label?: string | null
          categories?: NonNullable<Json>
          closed_at?: string | null
          concern_date?: string
          consent_obtained?: string | null
          created_at?: string
          facility_id?: string | null
          id?: string
          immediate_action?: string | null
          is_encrypted?: boolean
          module_id?: string | null
          narrative?: string
          outcome?: string | null
          project_id?: string
          referral_made?: NonNullable<Json>
          reported_by?: string | null
          severity?: string
          status?: string
          updated_at?: string
          vault_cipher?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "safeguarding_concerns_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "beneficiaries"
            referencedColumns: ["id"]
          },
        ]
      }
      safeguarding_notes: {
        Row: {
          author_id: string | null
          cipher: Json | null
          concern_id: string
          created_at: string
          id: string
          note: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          cipher?: Json | null
          concern_id: string
          created_at?: string
          id?: string
          note: string
          project_id: string
        }
        Update: {
          author_id?: string | null
          cipher?: Json | null
          concern_id?: string
          created_at?: string
          id?: string
          note?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "safeguarding_notes_concern_id_fkey"
            columns: ["concern_id"]
            isOneToOne: false
            referencedRelation: "safeguarding_concerns"
            referencedColumns: ["id"]
          },
        ]
      }
      safeguarding_officers: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          project_id: string
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          project_id: string
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          project_id?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      safeguarding_vault_keys: {
        Row: {
          created_at: string
          fingerprint: string
          id: string
          project_id: string
          public_jwk: NonNullable<Json>
          updated_at: string
          user_id: string
          wrapped_private_key: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fingerprint: string
          id?: string
          project_id: string
          public_jwk: NonNullable<Json>
          updated_at?: string
          user_id: string
          wrapped_private_key: NonNullable<Json>
        }
        Update: {
          created_at?: string
          fingerprint?: string
          id?: string
          project_id?: string
          public_jwk?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          wrapped_private_key?: NonNullable<Json>
        }
        Relationships: []
      }
      sarmaan_acsm_archived_submissions: {
        Row: {
          archived_at: string
          archived_by: string
          data: NonNullable<Json>
          form_id: string
          id: string
          original_created_at: string | null
          original_submission_id: string
          submitted_by: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          archived_by: string
          data?: NonNullable<Json>
          form_id: string
          id?: string
          original_created_at?: string | null
          original_submission_id: string
          submitted_by?: string | null
        }
        Update: {
          archived_at?: string
          archived_by?: string
          data?: NonNullable<Json>
          form_id?: string
          id?: string
          original_created_at?: string | null
          original_submission_id?: string
          submitted_by?: string | null
        }
        Relationships: []
      }
      sarmaan_form_access: {
        Row: {
          created_at: string
          form_id: string
          granted_by: string | null
          id: string
          project_id: string | null
          section_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form_id: string
          granted_by?: string | null
          id?: string
          project_id?: string | null
          section_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          form_id?: string
          granted_by?: string | null
          id?: string
          project_id?: string | null
          section_id?: string
          user_id?: string
        }
        Relationships: []
      }
      sbc_reports: {
        Row: {
          achievement_pct: number | null
          actions_next_steps: string | null
          actual_achieved: number | null
          age_18_35: number | null
          age_35_plus: number | null
          age_under18: number | null
          category: string | null
          communication_channel: string | null
          community: string | null
          contribution_story: string | null
          created_at: string
          created_by: string
          data_source: string | null
          date_reported: string | null
          engagement_type: string | null
          evidence: Json | null
          female_count: number | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          indicator: string | null
          indicator_level: string | null
          key_challenges: string | null
          lga: string | null
          male_count: number | null
          narrative_progress: string | null
          project_id: string | null
          reach_type: string | null
          reporting_level: string | null
          reporting_period: string | null
          responsible_officer: string | null
          stakeholder_type: string | null
          state: string | null
          status: string | null
          submission_status: string
          target_value: number | null
          unit_of_measure: string | null
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          achievement_pct?: number | null
          actions_next_steps?: string | null
          actual_achieved?: number | null
          age_18_35?: number | null
          age_35_plus?: number | null
          age_under18?: number | null
          category?: string | null
          communication_channel?: string | null
          community?: string | null
          contribution_story?: string | null
          created_at?: string
          created_by?: string
          data_source?: string | null
          date_reported?: string | null
          engagement_type?: string | null
          evidence?: Json | null
          female_count?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          indicator?: string | null
          indicator_level?: string | null
          key_challenges?: string | null
          lga?: string | null
          male_count?: number | null
          narrative_progress?: string | null
          project_id?: string | null
          reach_type?: string | null
          reporting_level?: string | null
          reporting_period?: string | null
          responsible_officer?: string | null
          stakeholder_type?: string | null
          state?: string | null
          status?: string | null
          submission_status?: string
          target_value?: number | null
          unit_of_measure?: string | null
          updated_at?: string
          ward?: string | null
        }
        Update: {
          achievement_pct?: number | null
          actions_next_steps?: string | null
          actual_achieved?: number | null
          age_18_35?: number | null
          age_35_plus?: number | null
          age_under18?: number | null
          category?: string | null
          communication_channel?: string | null
          community?: string | null
          contribution_story?: string | null
          created_at?: string
          created_by?: string
          data_source?: string | null
          date_reported?: string | null
          engagement_type?: string | null
          evidence?: Json | null
          female_count?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          indicator?: string | null
          indicator_level?: string | null
          key_challenges?: string | null
          lga?: string | null
          male_count?: number | null
          narrative_progress?: string | null
          project_id?: string | null
          reach_type?: string | null
          reporting_level?: string | null
          reporting_period?: string | null
          responsible_officer?: string | null
          stakeholder_type?: string | null
          state?: string | null
          status?: string | null
          submission_status?: string
          target_value?: number | null
          unit_of_measure?: string | null
          updated_at?: string
          ward?: string | null
        }
        Relationships: []
      }
      seeclear_kobo_schema: {
        Row: {
          choices: NonNullable<Json>
          created_at: string
          drift: NonNullable<Json>
          fields: NonNullable<Json>
          form_title: string | null
          form_uid: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          server_url: string
          submission_count: number
          synced_by: string | null
          updated_at: string
          version_id: string | null
        }
        ComputedFields: never
        Insert: {
          choices?: NonNullable<Json>
          created_at?: string
          drift?: NonNullable<Json>
          fields?: NonNullable<Json>
          form_title?: string | null
          form_uid: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          server_url?: string
          submission_count?: number
          synced_by?: string | null
          updated_at?: string
          version_id?: string | null
        }
        Update: {
          choices?: NonNullable<Json>
          created_at?: string
          drift?: NonNullable<Json>
          fields?: NonNullable<Json>
          form_title?: string | null
          form_uid?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          server_url?: string
          submission_count?: number
          synced_by?: string | null
          updated_at?: string
          version_id?: string | null
        }
        Relationships: []
      }
      seeclear_monitoring: {
        Row: {
          challenges: NonNullable<Json>
          client_submitted_at: string | null
          community: string | null
          complete_records: boolean | null
          created_at: string
          critical_gap: string | null
          date_of_visit: string | null
          equip_max: number | null
          equip_score: number | null
          equipment: NonNullable<Json>
          essential_supplies: boolean | null
          evidence: NonNullable<Json>
          facility_level: string | null
          facility_name: string | null
          focal_designation: string | null
          focal_name: string | null
          focal_phone: string | null
          functional_status: string | null
          general: NonNullable<Json>
          gps_accuracy: number | null
          gps_lat: number | null
          gps_lng: number | null
          hr_max: number | null
          hr_score: number | null
          id: string
          incharge_signature: string | null
          infra_max: number | null
          infra_score: number | null
          is_functional: boolean | null
          kobo_form_uid: string | null
          kobo_payload: Json | null
          lga: string | null
          monitor_id: string | null
          officer_signature: string | null
          overall_score: number | null
          ownership: string | null
          readiness_score: number | null
          recommendations: NonNullable<Json>
          referral_compliance: boolean | null
          referrals_completed: number | null
          referrals_made: number | null
          remarks: string | null
          source: string
          staff_on_duty: number | null
          state: string | null
          status: string
          submission_uuid: string | null
          team_members: NonNullable<Json>
          updated_at: string
          ward: string | null
        }
        ComputedFields: never
        Insert: {
          challenges?: NonNullable<Json>
          client_submitted_at?: string | null
          community?: string | null
          complete_records?: boolean | null
          created_at?: string
          critical_gap?: string | null
          date_of_visit?: string | null
          equip_max?: number | null
          equip_score?: number | null
          equipment?: NonNullable<Json>
          essential_supplies?: boolean | null
          evidence?: NonNullable<Json>
          facility_level?: string | null
          facility_name?: string | null
          focal_designation?: string | null
          focal_name?: string | null
          focal_phone?: string | null
          functional_status?: string | null
          general?: NonNullable<Json>
          gps_accuracy?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          hr_max?: number | null
          hr_score?: number | null
          id?: string
          incharge_signature?: string | null
          infra_max?: number | null
          infra_score?: number | null
          is_functional?: boolean | null
          kobo_form_uid?: string | null
          kobo_payload?: Json | null
          lga?: string | null
          monitor_id?: string | null
          officer_signature?: string | null
          overall_score?: number | null
          ownership?: string | null
          readiness_score?: number | null
          recommendations?: NonNullable<Json>
          referral_compliance?: boolean | null
          referrals_completed?: number | null
          referrals_made?: number | null
          remarks?: string | null
          source?: string
          staff_on_duty?: number | null
          state?: string | null
          status?: string
          submission_uuid?: string | null
          team_members?: NonNullable<Json>
          updated_at?: string
          ward?: string | null
        }
        Update: {
          challenges?: NonNullable<Json>
          client_submitted_at?: string | null
          community?: string | null
          complete_records?: boolean | null
          created_at?: string
          critical_gap?: string | null
          date_of_visit?: string | null
          equip_max?: number | null
          equip_score?: number | null
          equipment?: NonNullable<Json>
          essential_supplies?: boolean | null
          evidence?: NonNullable<Json>
          facility_level?: string | null
          facility_name?: string | null
          focal_designation?: string | null
          focal_name?: string | null
          focal_phone?: string | null
          functional_status?: string | null
          general?: NonNullable<Json>
          gps_accuracy?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          hr_max?: number | null
          hr_score?: number | null
          id?: string
          incharge_signature?: string | null
          infra_max?: number | null
          infra_score?: number | null
          is_functional?: boolean | null
          kobo_form_uid?: string | null
          kobo_payload?: Json | null
          lga?: string | null
          monitor_id?: string | null
          officer_signature?: string | null
          overall_score?: number | null
          ownership?: string | null
          readiness_score?: number | null
          recommendations?: NonNullable<Json>
          referral_compliance?: boolean | null
          referrals_completed?: number | null
          referrals_made?: number | null
          remarks?: string | null
          source?: string
          staff_on_duty?: number | null
          state?: string | null
          status?: string
          submission_uuid?: string | null
          team_members?: NonNullable<Json>
          updated_at?: string
          ward?: string | null
        }
        Relationships: []
      }
      sms_notification_log: {
        Row: {
          beneficiary_id: string | null
          created_at: string
          error: string | null
          id: string
          kind: string
          message_id: string | null
          phone: string | null
          project_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          message_id?: string | null
          phone?: string | null
          project_id: string
          status: string
        }
        Update: {
          beneficiary_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          message_id?: string | null
          phone?: string | null
          project_id?: string
          status?: string
        }
        Relationships: []
      }
      sms_settings: {
        Row: {
          enabled: boolean
          gateway_url: string
          message_overdue: string | null
          message_upcoming: string | null
          password: string | null
          project_id: string
          project_label: string | null
          updated_at: string
          updated_by: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          gateway_url?: string
          message_overdue?: string | null
          message_upcoming?: string | null
          password?: string | null
          project_id: string
          project_label?: string | null
          updated_at?: string
          updated_by?: string | null
          username?: string | null
        }
        Update: {
          enabled?: boolean
          gateway_url?: string
          message_overdue?: string | null
          message_upcoming?: string | null
          password?: string | null
          project_id?: string
          project_label?: string | null
          updated_at?: string
          updated_by?: string | null
          username?: string | null
        }
        Relationships: []
      }
      special_form_studio_audit: {
        Row: {
          action: string
          changed_by: string | null
          changed_by_email: string | null
          changed_by_name: string | null
          changes: NonNullable<Json>
          created_at: string
          form_id: string | null
          form_name: string | null
          id: string
          project_id: string | null
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_name?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          form_id?: string | null
          form_name?: string | null
          id?: string
          project_id?: string | null
          summary?: string | null
        }
        Update: {
          action?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_name?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          form_id?: string | null
          form_name?: string | null
          id?: string
          project_id?: string | null
          summary?: string | null
        }
        Relationships: []
      }
      standard_assessment_submissions: {
        Row: {
          activity_description: string | null
          created_at: string
          data: NonNullable<Json>
          demographics: NonNullable<Json>
          disability_flags: Json | null
          form_code: string
          id: string
          location: Json | null
          project_id: string | null
          score: number | null
          session_id: string | null
          severity: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_description?: string | null
          created_at?: string
          data?: NonNullable<Json>
          demographics?: NonNullable<Json>
          disability_flags?: Json | null
          form_code: string
          id?: string
          location?: Json | null
          project_id?: string | null
          score?: number | null
          session_id?: string | null
          severity?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_description?: string | null
          created_at?: string
          data?: NonNullable<Json>
          demographics?: NonNullable<Json>
          disability_flags?: Json | null
          form_code?: string
          id?: string
          location?: Json | null
          project_id?: string | null
          score?: number | null
          session_id?: string | null
          severity?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "standard_assessment_submissions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      standard_form_assignment_audit: {
        Row: {
          action: string
          changed_by: string
          created_at: string
          detail: string | null
          form_code: string | null
          id: string
          project_id: string | null
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_by: string
          created_at?: string
          detail?: string | null
          form_code?: string | null
          id?: string
          project_id?: string | null
          target_user_id: string
        }
        Update: {
          action?: string
          changed_by?: string
          created_at?: string
          detail?: string | null
          form_code?: string | null
          id?: string
          project_id?: string | null
          target_user_id?: string
        }
        Relationships: []
      }
      standard_form_disabled: {
        Row: {
          disabled_at: string
          disabled_by: string | null
          form_code: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          disabled_at?: string
          disabled_by?: string | null
          form_code: string
          reason?: string | null
        }
        Update: {
          disabled_at?: string
          disabled_by?: string | null
          form_code?: string
          reason?: string | null
        }
        Relationships: []
      }
      standard_form_user_restrictions: {
        Row: {
          created_at: string
          id: string
          restricted_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          restricted_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          restricted_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      stock_approver_assignments: {
        Row: {
          approver_user_id: string
          assigned_by: string | null
          created_at: string
          facility_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          approver_user_id: string
          assigned_by?: string | null
          created_at?: string
          facility_id?: string | null
          id?: string
        }
        Update: {
          approver_user_id?: string
          assigned_by?: string | null
          created_at?: string
          facility_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_approver_assignments_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          balance_after: number | null
          created_at: string
          drug_name: string
          facility_id: string
          id: string
          movement_type: Database["public"]["Enums"]["stock_movement_type"]
          notes: string | null
          patient_id: string | null
          patient_name: string | null
          performed_by: string | null
          quantity: number
          stock_id: string
        }
        ComputedFields: never
        Insert: {
          balance_after?: number | null
          created_at?: string
          drug_name: string
          facility_id: string
          id?: string
          movement_type: Database["public"]["Enums"]["stock_movement_type"]
          notes?: string | null
          patient_id?: string | null
          patient_name?: string | null
          performed_by?: string | null
          quantity: number
          stock_id: string
        }
        Update: {
          balance_after?: number | null
          created_at?: string
          drug_name?: string
          facility_id?: string
          id?: string
          movement_type?: Database["public"]["Enums"]["stock_movement_type"]
          notes?: string | null
          patient_id?: string | null
          patient_name?: string | null
          performed_by?: string | null
          quantity?: number
          stock_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_stock_id_fkey"
            columns: ["stock_id"]
            isOneToOne: false
            referencedRelation: "antidepressant_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_requests: {
        Row: {
          approver_id: string | null
          created_at: string
          drug_name: string
          facility_id: string
          id: string
          notes: string | null
          quantity_requested: number
          reason: Database["public"]["Enums"]["stock_request_reason"]
          requested_by: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["stock_request_status"]
          stock_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approver_id?: string | null
          created_at?: string
          drug_name: string
          facility_id: string
          id?: string
          notes?: string | null
          quantity_requested: number
          reason?: Database["public"]["Enums"]["stock_request_reason"]
          requested_by?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["stock_request_status"]
          stock_id?: string | null
          updated_at?: string
        }
        Update: {
          approver_id?: string | null
          created_at?: string
          drug_name?: string
          facility_id?: string
          id?: string
          notes?: string | null
          quantity_requested?: number
          reason?: Database["public"]["Enums"]["stock_request_reason"]
          requested_by?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["stock_request_status"]
          stock_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_requests_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "health_facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_requests_stock_id_fkey"
            columns: ["stock_id"]
            isOneToOne: false
            referencedRelation: "antidepressant_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      submission_anomalies: {
        Row: {
          anomaly_type: string
          collector_email: string | null
          collector_id: string | null
          collector_name: string | null
          created_at: string
          form_id: string | null
          form_name: string | null
          id: string
          local_time: string | null
          project_id: string | null
          project_name: string | null
          reason: string | null
          resolved_at: string | null
          resolved_by: string | null
          resolved_by_name: string | null
          status: string
          submission_id: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anomaly_type?: string
          collector_email?: string | null
          collector_id?: string | null
          collector_name?: string | null
          created_at?: string
          form_id?: string | null
          form_name?: string | null
          id?: string
          local_time?: string | null
          project_id?: string | null
          project_name?: string | null
          reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_by_name?: string | null
          status?: string
          submission_id: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          anomaly_type?: string
          collector_email?: string | null
          collector_id?: string | null
          collector_name?: string | null
          created_at?: string
          form_id?: string | null
          form_name?: string | null
          id?: string
          local_time?: string | null
          project_id?: string | null
          project_name?: string | null
          reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_by_name?: string | null
          status?: string
          submission_id?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      submission_edit_audit: {
        Row: {
          changed_at: string
          changed_by: string | null
          changed_by_name: string | null
          field_key: string
          field_label: string | null
          id: string
          new_value: string | null
          old_value: string | null
          source: string
          submission_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          field_key: string
          field_label?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          source?: string
          submission_id: string
          table_name?: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          field_key?: string
          field_label?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          source?: string
          submission_id?: string
          table_name?: string
        }
        Relationships: []
      }
      submission_versions: {
        Row: {
          change_summary: string | null
          change_type: string
          changed_at: string
          changed_by: string
          data: NonNullable<Json>
          id: string
          submission_id: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          change_summary?: string | null
          change_type?: string
          changed_at?: string
          changed_by: string
          data: NonNullable<Json>
          id?: string
          submission_id: string
          version_number?: number
        }
        Update: {
          change_summary?: string | null
          change_type?: string
          changed_at?: string
          changed_by?: string
          data?: NonNullable<Json>
          id?: string
          submission_id?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "submission_versions_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_versions_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "v_form_submissions_enriched"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_history: {
        Row: {
          completed_at: string | null
          created_at: string
          error_message: string | null
          form_id: string | null
          id: string
          project_id: string | null
          row_count: number | null
          sheet_name: string | null
          spreadsheet_id: string | null
          started_at: string
          status: string
          sync_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          form_id?: string | null
          id?: string
          project_id?: string | null
          row_count?: number | null
          sheet_name?: string | null
          spreadsheet_id?: string | null
          started_at?: string
          status?: string
          sync_type?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          form_id?: string | null
          id?: string
          project_id?: string | null
          row_count?: number | null
          sheet_name?: string | null
          spreadsheet_id?: string | null
          started_at?: string
          status?: string
          sync_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_history_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sync_history_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      task_audit_trail: {
        Row: {
          action: string
          changed_by: string
          created_at: string
          id: string
          new_status: string | null
          notes: string | null
          old_status: string | null
          task_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_by: string
          created_at?: string
          id?: string
          new_status?: string | null
          notes?: string | null
          old_status?: string | null
          task_id: string
        }
        Update: {
          action?: string
          changed_by?: string
          created_at?: string
          id?: string
          new_status?: string | null
          notes?: string | null
          old_status?: string | null
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_audit_trail_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "admin_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      trachoma_lga_surveys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          lga: string
          mda_rounds_since: number | null
          notes: string | null
          source: string | null
          state: string
          survey_type: string
          survey_year: number
          tf_ci_high: number | null
          tf_ci_low: number | null
          tf_prevalence: number | null
          tt_prevalence: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          lga: string
          mda_rounds_since?: number | null
          notes?: string | null
          source?: string | null
          state: string
          survey_type?: string
          survey_year: number
          tf_ci_high?: number | null
          tf_ci_low?: number | null
          tf_prevalence?: number | null
          tt_prevalence?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          lga?: string
          mda_rounds_since?: number | null
          notes?: string | null
          source?: string | null
          state?: string
          survey_type?: string
          survey_year?: number
          tf_ci_high?: number | null
          tf_ci_low?: number | null
          tf_prevalence?: number | null
          tt_prevalence?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      typing_indicators: {
        Row: {
          chat_group_id: string
          id: string
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_group_id: string
          id?: string
          started_at?: string
          user_id: string
        }
        Update: {
          chat_group_id?: string
          id?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "typing_indicators_chat_group_id_fkey"
            columns: ["chat_group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      uprp_submissions: {
        Row: {
          created_at: string
          documents: NonNullable<Json>
          id: string
          location: Json | null
          name_of_data_collector: string
          participants: NonNullable<Json>
          project_id: string | null
          training_center: string
          type_of_training: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          documents?: NonNullable<Json>
          id?: string
          location?: Json | null
          name_of_data_collector: string
          participants?: NonNullable<Json>
          project_id?: string | null
          training_center: string
          type_of_training: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          documents?: NonNullable<Json>
          id?: string
          location?: Json | null
          name_of_data_collector?: string
          participants?: NonNullable<Json>
          project_id?: string | null
          training_center?: string
          type_of_training?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "uprp_submissions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_cascade_assignments: {
        Row: {
          assigned_by: string | null
          created_at: string
          field_key: string
          form_id: string
          id: string
          user_id: string
          value: string
          value_label: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          field_key: string
          form_id: string
          id?: string
          user_id: string
          value: string
          value_label?: string | null
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          field_key?: string
          form_id?: string
          id?: string
          user_id?: string
          value?: string
          value_label?: string | null
        }
        Relationships: []
      }
      user_form_assignments: {
        Row: {
          assigned_by: string
          created_at: string
          expires_at: string | null
          form_id: string
          id: string
          starts_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by: string
          created_at?: string
          expires_at?: string | null
          form_id: string
          id?: string
          starts_at?: string | null
          user_id: string
        }
        Update: {
          assigned_by?: string
          created_at?: string
          expires_at?: string | null
          form_id?: string
          id?: string
          starts_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_form_assignments_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      user_geofence_assignments: {
        Row: {
          assigned_by: string
          created_at: string
          form_id: string
          geofence: NonNullable<Json>
          id: string
          source: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by: string
          created_at?: string
          form_id: string
          geofence: NonNullable<Json>
          id?: string
          source?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string
          created_at?: string
          form_id?: string
          geofence?: NonNullable<Json>
          id?: string
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_geofence_assignments_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      user_google_oauth_tokens: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string | null
          google_email: string | null
          id: string
          provider: string
          refresh_token: string | null
          scope: string | null
          token_type: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          expires_at?: string | null
          google_email?: string | null
          id?: string
          provider?: string
          refresh_token?: string | null
          scope?: string | null
          token_type?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string | null
          google_email?: string | null
          id?: string
          provider?: string
          refresh_token?: string | null
          scope?: string | null
          token_type?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_minimal_access: {
        Row: {
          created_at: string
          id: string
          restricted_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          restricted_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          restricted_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_page_access: {
        Row: {
          created_at: string
          expires_at: string | null
          granted_by: string
          id: string
          page_id: string
          scope_states: string[]
          starts_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          granted_by: string
          id?: string
          page_id: string
          scope_states?: string[]
          starts_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          granted_by?: string
          id?: string
          page_id?: string
          scope_states?: string[]
          starts_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_project_assignments: {
        Row: {
          assigned_by: string
          created_at: string
          expires_at: string | null
          id: string
          project_id: string
          starts_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by: string
          created_at?: string
          expires_at?: string | null
          id?: string
          project_id: string
          starts_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          project_id?: string
          starts_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_project_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_standard_form_assignments: {
        Row: {
          assigned_by: string | null
          created_at: string
          form_code: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          form_code: string
          id?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          form_code?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      voice_profiles: {
        Row: {
          consent_at: string | null
          consent_status: string
          consent_text: string | null
          created_at: string
          donor_email: string
          donor_name: string
          donor_user_id: string
          id: string
          is_active: boolean
          requested_at: string
          requested_by: string
          sample_duration_ms: number | null
          sample_path: string | null
          updated_at: string
          voice_features: Json | null
        }
        ComputedFields: never
        Insert: {
          consent_at?: string | null
          consent_status?: string
          consent_text?: string | null
          created_at?: string
          donor_email: string
          donor_name: string
          donor_user_id: string
          id?: string
          is_active?: boolean
          requested_at?: string
          requested_by: string
          sample_duration_ms?: number | null
          sample_path?: string | null
          updated_at?: string
          voice_features?: Json | null
        }
        Update: {
          consent_at?: string | null
          consent_status?: string
          consent_text?: string | null
          created_at?: string
          donor_email?: string
          donor_name?: string
          donor_user_id?: string
          id?: string
          is_active?: boolean
          requested_at?: string
          requested_by?: string
          sample_duration_ms?: number | null
          sample_path?: string | null
          updated_at?: string
          voice_features?: Json | null
        }
        Relationships: []
      }
      vr_simulation_access: {
        Row: {
          created_at: string
          granted_by: string
          id: string
          simulation_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by: string
          id?: string
          simulation_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          id?: string
          simulation_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vr_simulation_access_simulation_id_fkey"
            columns: ["simulation_id"]
            isOneToOne: false
            referencedRelation: "vr_simulations"
            referencedColumns: ["id"]
          },
        ]
      }
      vr_simulations: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          form_id: string | null
          id: string
          name: string
          project_id: string | null
          scenario_data: NonNullable<Json>
          simulation_type: string
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          form_id?: string | null
          id?: string
          name: string
          project_id?: string | null
          scenario_data?: NonNullable<Json>
          simulation_type?: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          form_id?: string | null
          id?: string
          name?: string
          project_id?: string | null
          scenario_data?: NonNullable<Json>
          simulation_type?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vr_simulations_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vr_simulations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_deliveries: {
        Row: {
          attempts: number
          created_at: string
          delivered_at: string | null
          duration_ms: number | null
          endpoint_id: string
          event: string
          event_id: string | null
          http_status: number | null
          id: string
          next_retry_at: string | null
          response_snippet: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          duration_ms?: number | null
          endpoint_id: string
          event: string
          event_id?: string | null
          http_status?: number | null
          id?: string
          next_retry_at?: string | null
          response_snippet?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          duration_ms?: number | null
          endpoint_id?: string
          event?: string
          event_id?: string | null
          http_status?: number | null
          id?: string
          next_retry_at?: string | null
          response_snippet?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "webhook_endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhook_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "webhook_events"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_endpoints: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          events: string[]
          id: string
          is_active: boolean
          project_id: string
          secret: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          events?: string[]
          id?: string
          is_active?: boolean
          project_id: string
          secret: string
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          events?: string[]
          id?: string
          is_active?: boolean
          project_id?: string
          secret?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_endpoints_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_events: {
        Row: {
          created_at: string
          event: string
          id: string
          payload: NonNullable<Json>
          processed: boolean
          project_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          id?: string
          payload: NonNullable<Json>
          processed?: boolean
          project_id: string
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          payload?: NonNullable<Json>
          processed?: boolean
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_notification_log: {
        Row: {
          beneficiary_id: string | null
          created_at: string
          error: string | null
          id: string
          kind: string
          message_id: string | null
          phone: string | null
          project_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          message_id?: string | null
          phone?: string | null
          project_id?: string | null
          status: string
        }
        Update: {
          beneficiary_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          message_id?: string | null
          phone?: string | null
          project_id?: string | null
          status?: string
        }
        Relationships: []
      }
      whatsapp_settings: {
        Row: {
          access_token: string | null
          business_account_id: string | null
          enabled: boolean
          phone_number_id: string | null
          project_id: string
          project_label: string
          template_language: string
          template_overdue: string
          template_upcoming: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          business_account_id?: string | null
          enabled?: boolean
          phone_number_id?: string | null
          project_id: string
          project_label?: string
          template_language?: string
          template_overdue?: string
          template_upcoming?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          access_token?: string | null
          business_account_id?: string | null
          enabled?: boolean
          phone_number_id?: string | null
          project_id?: string
          project_label?: string
          template_language?: string
          template_overdue?: string
          template_upcoming?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_settings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      workplan_activities: {
        Row: {
          activity: string
          comment: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          due_date: string
          id: string
          last_reminder_stage: string
          non_implementation_reason: string | null
          priority: string
          progress: number
          quarters: string[]
          reason_provided_at: string | null
          responsible_email: string | null
          responsible_person: string | null
          result: string
          sort_order: number
          start_date: string | null
          status: string
          support_needed: boolean
          target: string | null
          updated_at: string
          workplan_id: string
        }
        ComputedFields: never
        Insert: {
          activity: string
          comment?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          due_date: string
          id?: string
          last_reminder_stage?: string
          non_implementation_reason?: string | null
          priority?: string
          progress?: number
          quarters?: string[]
          reason_provided_at?: string | null
          responsible_email?: string | null
          responsible_person?: string | null
          result?: string
          sort_order?: number
          start_date?: string | null
          status?: string
          support_needed?: boolean
          target?: string | null
          updated_at?: string
          workplan_id: string
        }
        Update: {
          activity?: string
          comment?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          due_date?: string
          id?: string
          last_reminder_stage?: string
          non_implementation_reason?: string | null
          priority?: string
          progress?: number
          quarters?: string[]
          reason_provided_at?: string | null
          responsible_email?: string | null
          responsible_person?: string | null
          result?: string
          sort_order?: number
          start_date?: string | null
          status?: string
          support_needed?: boolean
          target?: string | null
          updated_at?: string
          workplan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workplan_activities_workplan_id_fkey"
            columns: ["workplan_id"]
            isOneToOne: false
            referencedRelation: "workplans"
            referencedColumns: ["id"]
          },
        ]
      }
      workplans: {
        Row: {
          created_at: string
          created_by: string
          developed_by: string | null
          donor_partner: string | null
          end_year: number
          id: string
          notes: string | null
          programme_area: string
          project_id: string | null
          project_no: string | null
          start_year: number
          status: string
          updated_at: string
          working_title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          developed_by?: string | null
          donor_partner?: string | null
          end_year?: number
          id?: string
          notes?: string | null
          programme_area?: string
          project_id?: string | null
          project_no?: string | null
          start_year?: number
          status?: string
          updated_at?: string
          working_title: string
        }
        Update: {
          created_at?: string
          created_by?: string
          developed_by?: string | null
          donor_partner?: string | null
          end_year?: number
          id?: string
          notes?: string | null
          programme_area?: string
          project_id?: string | null
          project_no?: string | null
          start_year?: number
          status?: string
          updated_at?: string
          working_title?: string
        }
        Relationships: []
      }
    }
    Views: {
      project_device_activity: {
        Row: {
          device_id: string | null
          device_row_id: string | null
          label: string | null
          last_record_at: string | null
          last_seen_at: string | null
          project_id: string | null
          records_received: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "project_devices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      v_form_submissions_enriched: {
        Row: {
          client_submitted_at: string | null
          created_at: string | null
          data: Json | null
          form_id: string | null
          form_name: string | null
          form_project_id: string | null
          form_status: string | null
          id: string | null
          location: Json | null
          status: string | null
          submission_type: string | null
          submission_uuid: string | null
          submitted_at: string | null
          submitter_designation:
            | Database["public"]["Enums"]["user_designation"]
            | null
          submitter_email: string | null
          submitter_first_name: string | null
          submitter_last_name: string | null
          synced_at: string | null
          updated_at: string | null
          user_id: string | null
          version: number | null
          within_geofence: boolean | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "form_submissions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forms_project_id_fkey"
            columns: ["form_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      v_microplan_entries_enriched: {
        Row: {
          accessibility: string | null
          campaign_type: string | null
          catchment_boundary: Json | null
          cdd_from_community: boolean | null
          cdd_names: string | null
          cdd_phone_numbers: string | null
          community_distance_to_flhf_km: number | null
          community_gps_accuracy: number | null
          community_lat_override: number | null
          community_latitude: number | null
          community_leader_name: string | null
          community_leader_phone: string | null
          community_lng_override: number | null
          community_longitude: number | null
          community_name: string | null
          created_at: string | null
          created_by: string | null
          estimated_adults_15_plus: number | null
          estimated_children_0_4: number | null
          estimated_children_5_14: number | null
          estimated_total_population: number | null
          flhf_incharge_name: string | null
          flhf_incharge_phone: string | null
          flhf_lat_override: number | null
          flhf_latitude: number | null
          flhf_lng_override: number | null
          flhf_longitude: number | null
          flhf_name: string | null
          gps_overridden_at: string | null
          gps_overridden_by: string | null
          households_treated: number | null
          id: string | null
          lga: string | null
          medicine_reversed_other: string | null
          medicine_reversed_to: string | null
          medicine_used: number | null
          notes: string | null
          number_of_households: number | null
          population_source: string | null
          project_id: string | null
          pwd_albinism: number | null
          pwd_communication: number | null
          pwd_hearing: number | null
          pwd_intellectual: number | null
          pwd_physical: number | null
          pwd_selfcare: number | null
          pwd_total: number | null
          pwd_visual: number | null
          reference_entity_type: string | null
          reference_latitude: number | null
          reference_location_id: string | null
          reference_longitude: number | null
          reference_name: string | null
          security_clearance: string | null
          settlement_distance_to_flhf_km: number | null
          settlement_lat_override: number | null
          settlement_latitude: number | null
          settlement_lng_override: number | null
          settlement_longitude: number | null
          settlement_mai_unguwa: string | null
          settlement_name: string | null
          state: string | null
          status: string | null
          terrain_type: string | null
          total_households_reported: number | null
          total_households_treated: number | null
          total_treated: number | null
          trachoma_0_5_months: number | null
          trachoma_15_plus: number | null
          trachoma_6m_6y: number | null
          trachoma_7_14y: number | null
          updated_at: string | null
          updated_by: string | null
          ward: string | null
          year_of_microplanning: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "microplan_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      v_user_project_assignments_enriched: {
        Row: {
          assigned_by: string | null
          created_at: string | null
          expires_at: string | null
          id: string | null
          project_end_date: string | null
          project_id: string | null
          project_name: string | null
          project_start_date: string | null
          project_status: string | null
          starts_at: string | null
          updated_at: string | null
          user_approval_status: string | null
          user_designation:
            | Database["public"]["Enums"]["user_designation"]
            | null
          user_email: string | null
          user_first_name: string | null
          user_id: string | null
          user_last_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "user_project_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _after_hours_allowed_tables: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      _after_hours_insert_one: {
        Args: { p_obj: Json; p_table: string }
        Returns: undefined
      }
      _after_hours_reviewers: {
        Args: { p_project_id: string }
        Returns: {
          uid: string
        }[]
      }
      _training_metrics: {
        Args: { _end: string; _project_id: string; _start: string }
        Returns: {
          activity_code: string
          improved: number
          last_at: string
          mean_gain: number
          mean_post: number
          mean_pre: number
          measure: string
          paired: number
          participants: number
          passed: number
          post_count: number
          pre_count: number
          quiz_count: number
        }[]
      }
      accept_beneficiary_referral: {
        Args: { _referral_id: string }
        Returns: undefined
      }
      accessible_form_ids: { Args: { _user_id: string }; Returns: string[] }
      accessible_project_ids: { Args: { _user_id: string }; Returns: string[] }
      ai_policy_reward: {
        Args: { _policy_id: string; _reward: number }
        Returns: undefined
      }
      ai_route_reward: {
        Args: { _class: string; _model: string; _reward: number; _tier: string }
        Returns: undefined
      }
      ai_row_visible: {
        Args: { _created_by: string; _project_id: string }
        Returns: boolean
      }
      approve_after_hours_request: {
        Args: { p_id: string }
        Returns: undefined
      }
      attach_record_photos: {
        Args: { _kind: string; _paths: string[]; _record: string; _uid: string }
        Returns: undefined
      }
      audit_realtime_rls_coverage: {
        Args: Record<PropertyKey, never>
        Returns: {
          has_select_policy: boolean
          rls_enabled: boolean
          table_name: string
        }[]
      }
      authorize_realtime_subscription: {
        Args: { _topic: string }
        Returns: Json
      }
      beneficiary_in_user_scope: {
        Args: {
          _beneficiary: string
          _created_by: string
          _project: string
          _uid: string
        }
        Returns: boolean
      }
      beneficiary_progress_reviews: {
        Args: { _beneficiary: string }
        Returns: Json
      }
      bulk_grant_ces_roles: {
        Args: { _project_id: string; _roles: string[]; _user_ids: string[] }
        Returns: number
      }
      can_access_case: {
        Args: { _case_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_form_dashboard: {
        Args: { _form_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_irf_category: {
        Args: { _category: string; _project: string }
        Returns: boolean
      }
      can_access_microplanning: { Args: { _user_id: string }; Returns: boolean }
      can_access_presence_topic: { Args: { _topic: string }; Returns: boolean }
      can_approve_beneficiary_delete: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      can_bulk_data: {
        Args: { _action: string; _user_id: string }
        Returns: boolean
      }
      can_create_dashboard: {
        Args: { _form_id: string; _user_id: string }
        Returns: boolean
      }
      can_edit_dashboard: { Args: { _user_id: string }; Returns: boolean }
      can_edit_dashboard_row: {
        Args: { _dashboard_id: string; _user_id: string }
        Returns: boolean
      }
      can_edit_dashboards: { Args: { _user_id: string }; Returns: boolean }
      can_eye_report: {
        Args: { _project: string; _user: string }
        Returns: boolean
      }
      can_join_mesh_room: { Args: { _room_id: string }; Returns: boolean }
      can_locate_community: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_at_facility: {
        Args: { _facility_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_case: {
        Args: { _case_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_dashboards: { Args: { _user_id: string }; Returns: boolean }
      can_manage_donor_viewers: {
        Args: { _project_id: string }
        Returns: boolean
      }
      can_manage_form: {
        Args: { _form_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_microplan_access: { Args: { _uid: string }; Returns: boolean }
      can_manage_project_reporting: {
        Args: { _project_id: string }
        Returns: boolean
      }
      can_peer_validate_survey: {
        Args: { _survey_id: string; _user_id: string }
        Returns: boolean
      }
      can_read_case_note: {
        Args: { _author_id: string; _case_id: string; _visibility: string }
        Returns: boolean
      }
      can_read_mesh_signal: {
        Args: { _room_id: string; _to_peer: string }
        Returns: boolean
      }
      can_read_microplan_entry: {
        Args: {
          _community: string
          _flhf: string
          _lga: string
          _project_id: string
          _settlement: string
          _state: string
          _user_id: string
          _ward: string
        }
        Returns: boolean
      }
      can_read_quiz_kobo: {
        Args: { _quiz_id: string; _user_id: string }
        Returns: boolean
      }
      can_record_at_facility: {
        Args: { _facility_id: string; _user_id: string }
        Returns: boolean
      }
      can_review_after_hours: {
        Args: { p_project_id: string }
        Returns: boolean
      }
      can_survey_households: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      can_use_project_media: {
        Args: { _name: string; _uid: string; _write?: boolean }
        Returns: boolean
      }
      can_view_all_locations: { Args: { _user_id: string }; Returns: boolean }
      can_view_checklist_dashboard: {
        Args: { _user_id: string }
        Returns: boolean
      }
      can_view_eye_dashboard: {
        Args: { _project: string; _user: string }
        Returns: boolean
      }
      can_view_form_submissions: {
        Args: { _form_id: string; _user_id: string }
        Returns: boolean
      }
      can_view_project_feedback: {
        Args: { _project_id: string }
        Returns: boolean
      }
      can_view_training_indicators: {
        Args: { _project_id: string }
        Returns: boolean
      }
      can_write_case: {
        Args: { _case_id: string; _user_id: string }
        Returns: boolean
      }
      can_write_mesh_signal: {
        Args: {
          _from_peer: string
          _kind: string
          _room_id: string
          _to_peer: string
        }
        Returns: boolean
      }
      catalogue_land_features: { Args: { _rows: Json }; Returns: number }
      chat_read_marks: {
        Args: { _group: string }
        Returns: {
          read_to: string
          user_id: string
        }[]
      }
      claim_brain_for_training: {
        Args: { _limit: number; _min_steps: number }
        Returns: {
          brain_key: string
          checkpoint: NonNullable<Json>
          columns: number
          corpus_rows: number
          module_id: string
          project_id: string
          server_lease_until: string | null
          server_steps: number
          server_trained_at: string | null
          steps: number
          updated_at: string
          updated_by: string | null
          val_loss: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "brain_models"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_external_quiz_sync: { Args: { p_id: string }; Returns: boolean }
      current_user_can_build_mda_followups: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      current_user_can_build_mda_followups_for_project: {
        Args: { p_project_id: string }
        Returns: boolean
      }
      decide_beneficiary_delete_request: {
        Args: { _approve: boolean; _note?: string; _request_id: string }
        Returns: undefined
      }
      delete_eye_who_surveys: {
        Args: { _ids?: string[]; _project: string }
        Returns: string[]
      }
      derive_facility_code: { Args: { _name: string }; Returns: string }
      donor_field_activity: {
        Args: { _limit?: number; _project_id: string }
        Returns: Json
      }
      donor_project_aggregates: { Args: { _project_id: string }; Returns: Json }
      effective_programme_permissions: {
        Args: { _project: string; _uid: string }
        Returns: Json
      }
      emit_webhook_event: {
        Args: { _event: string; _payload: Json; _project_id: string }
        Returns: undefined
      }
      enqueue_monthly_report_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ensure_ces_field_roles: {
        Args: { _project_id: string }
        Returns: undefined
      }
      ensure_hands_staff_group: {
        Args: { _project_id: string }
        Returns: string
      }
      eye_report_enabled: { Args: { _project: string }; Returns: boolean }
      facility_access_level: { Args: { _facility_id: string }; Returns: string }
      facility_access_level_for: {
        Args: { _facility_id: string; _user_id: string }
        Returns: string
      }
      facility_restricted_user: { Args: { _uid: string }; Returns: boolean }
      focal_beneficiary_scope: {
        Args: {
          _bid: string
          _manage?: boolean
          _uid: string
          _write?: boolean
        }
        Returns: boolean
      }
      focal_component_allowed: { Args: { _key: string }; Returns: boolean }
      focal_has_facility: {
        Args: { _fid: string; _uid: string }
        Returns: boolean
      }
      focal_household_scope: {
        Args: { _hid: string; _uid: string; _write?: boolean }
        Returns: boolean
      }
      focal_media_scope: {
        Args: { _path: string; _uid: string; _write?: boolean }
        Returns: boolean
      }
      get_direct_unread_by_user: {
        Args: Record<PropertyKey, never>
        Returns: {
          sender_id: string
          unread_count: number
        }[]
      }
      get_my_chat_groups: {
        Args: { _project_id: string }
        Returns: {
          created_at: string
          created_by: string
          description: string | null
          form_id: string | null
          icon_url: string | null
          id: string
          is_default: boolean
          is_protected: boolean
          name: string
          project_id: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "chat_groups"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_my_microplan_project_access: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_level: string
          project_id: string
          project_name: string
        }[]
      }
      get_project_chat_members: {
        Args: { _project_id: string }
        Returns: {
          avatar_url: string
          designation: string
          email: string
          full_name: string
          user_id: string
        }[]
      }
      get_project_unread_count: {
        Args: { p_project_id: string; p_user_id: string }
        Returns: number
      }
      get_proximity_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          archived: boolean
          conversation_id: string
          last_message: string
          last_message_at: string
          last_sender_id: string
          other_id: string
          other_name: string
          status: string
          unread_count: number
          updated_at: string
        }[]
      }
      get_quiz_kobo_config_safe: {
        Args: { _quiz_id: string }
        Returns: {
          created_at: string
          created_by: string
          form_title: string
          form_uid: string
          id: string
          identity_fields: Json
          last_event_at: string
          last_sync_at: string
          question_config: Json
          quiz_id: string
          server_url: string
          sync_mode: string
          updated_at: string
        }[]
      }
      get_quiz_questions_for_attempt: {
        Args: { p_quiz_id: string }
        Returns: {
          id: string
          options: Json
          points: number
          question_text: string
          question_type: string
          quiz_id: string
          sort_order: number
        }[]
      }
      get_unread_count: {
        Args: { p_chat_group_id: string; p_user_id: string }
        Returns: number
      }
      graduation_portal_stages: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      has_active_mda_lens: { Args: { _user_id: string }; Returns: boolean }
      has_ces_role: {
        Args: { _project_id: string; _role: string; _user_id: string }
        Returns: boolean
      }
      has_facility_access_to_beneficiary: {
        Args: { _beneficiary_id: string; _user_id: string }
        Returns: boolean
      }
      has_field_designation: { Args: { _user_id: string }; Returns: boolean }
      has_form_assignment: {
        Args: { _form_id: string; _user_id: string }
        Returns: boolean
      }
      has_microplan_form_access: {
        Args: { _user_id: string }
        Returns: boolean
      }
      has_minimal_access: { Args: { _user_id: string }; Returns: boolean }
      has_page_access: {
        Args: { _page_id: string; _user_id: string }
        Returns: boolean
      }
      has_quiz_analytics_access: {
        Args: { _quiz_id: string; _user_id: string }
        Returns: boolean
      }
      has_quiz_page_access: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_standard_form: {
        Args: { _code: string; _user_id: string }
        Returns: boolean
      }
      import_microplan_excel: {
        Args: { _project_id: string; _rows: Json }
        Returns: Json
      }
      import_quiz_questions: {
        Args: { p_questions: Json; p_quiz_id: string }
        Returns: number
      }
      increment_device_records: {
        Args: { _count: number; _device_row_id: string }
        Returns: undefined
      }
      ingest_cases: {
        Args: { _rows: Json }
        Returns: {
          accepted_id: string
        }[]
      }
      ingest_form_submissions: {
        Args: { _rows: Json }
        Returns: {
          accepted_uuid: string
        }[]
      }
      invoke_mda_sync_job: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      is_active: { Args: { _user_id: string }; Returns: boolean }
      is_active_programme_member: {
        Args: { _project: string; _uid: string }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_assignment_active: {
        Args: { _expires_at: string; _starts_at: string }
        Returns: boolean
      }
      is_case_team_member: {
        Args: { _case_id: string; _user_id: string }
        Returns: boolean
      }
      is_chat_group_admin: {
        Args: { _chat_group_id: string; _user_id: string }
        Returns: boolean
      }
      is_chat_group_member: {
        Args: { _chat_group_id: string; _user_id: string }
        Returns: boolean
      }
      is_co_owner: { Args: { _user_id: string }; Returns: boolean }
      is_dashboard_admin: { Args: { _user_id: string }; Returns: boolean }
      is_donor_viewer: { Args: { _project_id: string }; Returns: boolean }
      is_email_deleted: { Args: { _email: string }; Returns: boolean }
      is_facility_focal: {
        Args: { _facility_id: string; _user_id: string }
        Returns: boolean
      }
      is_irf_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_mda_checklist_form: {
        Args: { _name: string; _settings: Json }
        Returns: boolean
      }
      is_mesh_room_member: { Args: { _room_id: string }; Returns: boolean }
      is_office_approver: {
        Args: { _role: string; _user_id: string }
        Returns: boolean
      }
      is_owner: { Args: { _user_id: string }; Returns: boolean }
      is_owner_email: { Args: { _email: string }; Returns: boolean }
      is_owner_level: { Args: { _user_id: string }; Returns: boolean }
      is_owner_or_co_owner: { Args: { _user_id: string }; Returns: boolean }
      is_platform_owner: { Args: { _user_id: string }; Returns: boolean }
      is_programme_officer: { Args: { _project_id: string }; Returns: boolean }
      is_project_member: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_proximity_message_participant: {
        Args: { _message_id: string }
        Returns: boolean
      }
      is_proximity_participant: { Args: { _user_id: string }; Returns: boolean }
      is_safeguarding_officer: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_sarmaan_form_grantee: {
        Args: { _form_id: string; _user_id: string }
        Returns: boolean
      }
      is_standard_forms_restricted: {
        Args: { _user_id: string }
        Returns: boolean
      }
      is_within_proximity_radius: {
        Args: { _target: string; _viewer: string }
        Returns: boolean
      }
      jsonb_replace_local_reference_ids: {
        Args: { _value: Json }
        Returns: Json
      }
      link_beneficiary_portal: {
        Args: { _active?: boolean; _beneficiary: string; _email: string }
        Returns: string
      }
      list_microplan_project_members: {
        Args: { _project_id: string }
        Returns: {
          assigned_role: string
          designation: string
          effective_access: string
          email: string
          first_name: string
          is_member: boolean
          last_name: string
          user_id: string
        }[]
      }
      livelihood_pathway_rows: {
        Args: { _beneficiary?: string; _components: string[]; _project: string }
        Returns: {
          assessed: boolean
          case_id: string
          full_name: string
          gate: Json
          id: string
          lga: string
          stages: Json
          state: string
          verified: boolean
          village: string
          ward: string
        }[]
      }
      log_access_attempt: {
        Args: {
          _action: string
          _decision: string
          _metadata?: Json
          _reason?: string
          _resource_id: string
          _resource_type: string
        }
        Returns: undefined
      }
      log_client_error: {
        Args: {
          _component: string
          _component_stack?: string
          _message: string
          _metadata?: Json
          _route?: string
          _stack?: string
          _user_agent?: string
        }
        Returns: string
      }
      match_ai_memory: {
        Args: {
          _embedding: string
          _kinds?: string[]
          _match_count?: number
          _min_similarity?: number
          _user_id?: string
        }
        Returns: {
          content: string
          id: string
          kind: string
          metadata: Json
          similarity: number
          title: string
        }[]
      }
      match_wash_source: {
        Args: { _project_id: string; _village: string; _ward: string }
        Returns: string
      }
      mda_lens_allows_project: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      mda_lens_allows_row: {
        Args: {
          _campaign_type: string
          _lga: string
          _project_id: string
          _state: string
          _user_id: string
          _ward: string
        }
        Returns: boolean
      }
      mda_lens_geo_key: { Args: { _v: string }; Returns: string }
      mda_lens_write_allowed: { Args: { _user_id: string }; Returns: boolean }
      member_component_ok: {
        Args: {
          _component: string
          _project: string
          _recorded_by: string
          _uid: string
        }
        Returns: boolean
      }
      member_components: {
        Args: { _project: string; _uid: string }
        Returns: string[]
      }
      member_record_scope_ok: {
        Args: { _beneficiary: string; _project: string; _uid: string }
        Returns: boolean
      }
      merge_beneficiaries: {
        Args: { _drop: string; _keep: string; _profile?: Json }
        Returns: undefined
      }
      mesh_room_project: { Args: { _room_id: string }; Returns: string }
      microplan_campaign_key: { Args: { _campaign: string }; Returns: string }
      microplan_distinct_geography:
        | {
            Args: { _states?: string[] }
            Returns: {
              community_name: string
              flhf_name: string
              lga: string
              settlement_name: string
              state: string
              ward: string
            }[]
          }
        | {
            Args: { _project_ids?: string[]; _states?: string[] }
            Returns: {
              community_name: string
              flhf_name: string
              lga: string
              settlement_name: string
              state: string
              ward: string
            }[]
          }
      microplan_existing_entries: {
        Args: { _project: string; _rows: Json }
        Returns: {
          at: number
          blocked: boolean
          community_name: string
          created_at: string
          exact: boolean
          flhf_name: string
          id: string
          settlement_name: string
        }[]
      }
      microplan_name_key: {
        Args: { _facility?: boolean; _name: string }
        Returns: string
      }
      microplan_names_match: {
        Args: { _a: string; _b: string; _facility?: boolean }
        Returns: boolean
      }
      microplan_place_in_project_scope: {
        Args: {
          _lga: string
          _lgas: string[]
          _state: string
          _states: string[]
          _ward: string
          _wards: string[]
        }
        Returns: boolean
      }
      microplan_project_access_level: {
        Args: { _project: string; _uid: string }
        Returns: string
      }
      microplan_repeat_candidates: {
        Args: {
          _campaign: string
          _community: string
          _flhf: string
          _lga: string
          _mda: string
          _project: string
          _self: string
          _state: string
          _year: number
        }
        Returns: {
          community_name: string
          created_at: string
          exact_place: boolean
          flhf_name: string
          id: string
          is_blank: boolean
          is_rollup: boolean
          settlement_name: string
        }[]
      }
      microplan_row_role_allowed: {
        Args: {
          _community: string
          _creator: string
          _flhf: string
          _lga: string
          _project: string
          _settlement: string
          _state: string
          _uid: string
          _ward: string
        }
        Returns: boolean
      }
      mp_rls_access_projects: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      mp_rls_dashboard_projects: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      mp_rls_has_designations: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      mp_rls_lens_projects: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      mp_rls_row_scope: {
        Args: {
          _community: string
          _flhf: string
          _lga: string
          _settlement: string
          _state: string
          _ward: string
        }
        Returns: boolean
      }
      mp_rls_unrestricted: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_beneficiary_pathways: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      next_beneficiary_case_id:
        | { Args: { _module_id: string }; Returns: string }
        | {
            Args: { _facility_id?: string; _module_id: string }
            Returns: string
          }
      office_form_approver_role: {
        Args: { _form_code: string }
        Returns: string
      }
      owner_archive_irf_duplicates: {
        Args: { _ids: string[]; _reason?: string }
        Returns: number
      }
      owner_archive_mda_submissions: {
        Args: { _form_id: string; _from?: string; _to?: string }
        Returns: Json
      }
      owner_bulk_delete_records: {
        Args: {
          _archive?: boolean
          _filter_column?: string
          _filter_value?: string
          _from?: string
          _table: string
          _to?: string
        }
        Returns: Json
      }
      owner_cascade_delete_ces: {
        Args: { _communities?: string[]; _project_id: string }
        Returns: Json
      }
      owner_clear_form_submissions: {
        Args: { _form_id: string }
        Returns: Json
      }
      owner_clear_microplanning: {
        Args: {
          _lga?: string
          _project_id?: string
          _state?: string
          _year?: number
        }
        Returns: Json
      }
      owner_delete_assert_allowed: {
        Args: { _table: string }
        Returns: undefined
      }
      owner_delete_irf_duplicates: { Args: { _ids: string[] }; Returns: number }
      owner_delete_records: {
        Args: { _archive?: boolean; _ids: string[]; _table: string }
        Returns: Json
      }
      owner_factory_reset: { Args: { _confirm: string }; Returns: Json }
      owner_mda_data_summary: { Args: { _form_id: string }; Returns: Json }
      owner_permanent_delete_mda_submissions: {
        Args: { _form_id: string; _from?: string; _to?: string }
        Returns: Json
      }
      owner_reset_bloomberg_validation_data: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      owner_restore_irf_report: {
        Args: { _archive_id: string }
        Returns: string
      }
      owner_restore_mda_submissions: {
        Args: { _form_id: string; _from?: string; _to?: string }
        Returns: Json
      }
      owner_restore_records: { Args: { _record_ids: string[] }; Returns: Json }
      presence_topic_project: { Args: { _topic: string }; Returns: string }
      profile_co_owner_flag: { Args: { _user_id: string }; Returns: boolean }
      profile_device_metadata: {
        Args: { _user_ids?: string[] }
        Returns: {
          device_info: Json
          device_phone_number: string
          last_ip_address: string
          user_id: string
        }[]
      }
      profile_owner_flag: { Args: { _user_id: string }; Returns: boolean }
      programme_action_allowed: {
        Args: { _action: string; _project: string; _uid: string }
        Returns: boolean
      }
      programme_area_matches: {
        Args: { _areas: string[]; _component: string }
        Returns: boolean
      }
      programme_knowledge_metrics: {
        Args: { _end: string; _project_id: string; _start: string }
        Returns: {
          activity_code: string
          improved: number
          mean_gain: number
          paired: number
          quiz_count: number
        }[]
      }
      programme_training_indicators: {
        Args: { _project_id: string }
        Returns: Json
      }
      programme_training_metrics: {
        Args: { _end?: string; _project_id: string; _start?: string }
        Returns: {
          activity_code: string
          improved: number
          last_at: string
          mean_gain: number
          mean_post: number
          mean_pre: number
          measure: string
          paired: number
          participants: number
          passed: number
          post_count: number
          pre_count: number
          quiz_count: number
        }[]
      }
      prune_mda_lens_access_events: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      quiz_certificate_candidates: {
        Args: { p_quiz: string; p_test?: string }
        Returns: {
          completed_at: string
          participant_name: string
          passed: boolean
          percentage: number
          result_id: string
          source: string
        }[]
      }
      quiz_certificate_email_recipients: {
        Args: { p_quiz: string; p_test?: string }
        Returns: {
          completed_at: string
          email: string
          email_origin: string
          participant_name: string
          passed: boolean
          percentage: number
          result_id: string
          source: string
        }[]
      }
      record_inactive_login_attempt: {
        Args: {
          _attempted_user_id?: string
          _created_at?: string
          _email: string
          _metadata?: Json
          _mode?: string
          _reason: string
          _user_agent?: string
        }
        Returns: string
      }
      records_follow_up_counts: {
        Args: { _lost_after?: number; _project: string }
        Returns: {
          due: number
          lost: number
          unserved: number
        }[]
      }
      records_follow_up_rows: {
        Args: { _lost_after?: number; _project: string }
        Returns: {
          case_id: string
          created_at: string
          full_name: string
          id: string
          is_due: boolean
          is_lost: boolean
          is_unserved: boolean
          last_contact: string
          lga: string
          next_due: string
          risk_level: string
          service_count: number
          state: string
          status: string
          village: string
          ward: string
        }[]
      }
      register_confirmed_mmdp_case: {
        Args: { _case_id: string; _facility_id: string }
        Returns: string
      }
      reject_after_hours_request: {
        Args: { p_id: string; p_note?: string }
        Returns: undefined
      }
      remove_duplicate_settlements: {
        Args: { _pairs: Json; _project_id: string }
        Returns: string[]
      }
      request_after_hours_submission: {
        Args: {
          p_form_label?: string
          p_payload: Json
          p_project_id?: string
          p_reason: string
          p_table: string
        }
        Returns: string
      }
      reset_quiz_attempts: {
        Args: { p_attempt_type?: string; p_quiz_id: string }
        Returns: number
      }
      review_beneficiary_progress: {
        Args: { _approve: boolean; _notes?: string; _submission: string }
        Returns: string
      }
      save_graduation_gate: {
        Args: { _beneficiary: string; _gate: Json }
        Returns: string
      }
      save_quiz_certificate_contact: {
        Args: {
          p_confirmed?: boolean
          p_email: string
          p_quiz: string
          p_result: string
          p_source: string
        }
        Returns: undefined
      }
      save_quiz_kobo_config: { Args: { p_config: Json }; Returns: string }
      service_in_user_scope: {
        Args: {
          _component: string
          _project: string
          _recorded_by: string
          _uid: string
        }
        Returns: boolean
      }
      set_microplan_project_role: {
        Args: { _project_id: string; _role: string; _user_id: string }
        Returns: string
      }
      set_proximity_conversation_flag: {
        Args: { _action: string; _conversation_id: string }
        Returns: undefined
      }
      shares_project_with: {
        Args: { _a: string; _b: string }
        Returns: boolean
      }
      shares_proximity_conversation: {
        Args: { _target: string; _viewer: string }
        Returns: boolean
      }
      start_proximity_conversation: {
        Args: { _other: string }
        Returns: string
      }
      store_external_quiz_responses: {
        Args: { p_responses: Json; p_sync_id: string }
        Returns: number
      }
      submit_beneficiary_progress: {
        Args: {
          _account: string
          _date: string
          _notes: string
          _stage: string
        }
        Returns: string
      }
      submit_bloomberg_validation: { Args: { _row: Json }; Returns: Json }
      submit_quiz_attempt: {
        Args: {
          p_answers: Json
          p_attempt_type: string
          p_quiz_id: string
          p_started_at: string
        }
        Returns: {
          attempt_id: string
          percentage: number
          score: number
          total_points: number
        }[]
      }
      submit_witness_verification: {
        Args: {
          _device_hash: string
          _household_id: string
          _lat: number
          _lng: number
          _survey_id: string
          _window_hours?: number
        }
        Returns: Json
      }
      supervisor_hourly_submissions: {
        Args: { _range_from: string; _range_to: string }
        Returns: {
          cnt: number
          hour: number
        }[]
      }
      supervisor_user_metrics: {
        Args: {
          _range_from: string
          _range_to: string
          _today_end: string
          _today_start: string
        }
        Returns: {
          form_ids: string[]
          geo_total: number
          geo_within: number
          last_data: Json
          last_location: Json
          last_submission_at: string
          subs_today: number
          subs_total: number
          today_max: string
          today_min: string
          user_id: string
        }[]
      }
      sync_mda_offline_rewritten_keys: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      update_submission_guarded: {
        Args: {
          p_data: Json
          p_expected_version: number
          p_id: string
          p_location?: Json
          p_status?: string
          p_within_geofence?: boolean
        }
        Returns: {
          conflict: boolean
          data: Json
          form_id: string
          id: string
          location: Json
          status: string
          updated_at: string
          user_id: string
          version: number
          within_geofence: boolean
        }[]
      }
      user_can_access_chat_group: {
        Args: { _chat_group_id: string; _user_id: string }
        Returns: boolean
      }
      user_can_enter_microplan: {
        Args: { _project_id: string; _state: string; _uid: string }
        Returns: boolean
      }
      user_cascade_allows: {
        Args: { _fields: Json; _form_id: string; _user_id: string }
        Returns: boolean
      }
      user_facility_ids: { Args: { _user_id: string }; Returns: string[] }
      user_has_microplan_project_access: {
        Args: { _uid: string }
        Returns: boolean
      }
      user_has_microplan_scope: {
        Args: {
          _community: string
          _flhf: string
          _lga: string
          _settlement: string
          _state: string
          _user_id: string
          _ward: string
        }
        Returns: boolean
      }
      user_programme_areas: {
        Args: { _project: string; _uid: string }
        Returns: string[]
      }
      validate_api_key: {
        Args: { _key_hash: string }
        Returns: {
          key_id: string
          project_id: string
          scopes: string[]
        }[]
      }
      visible_form_submission_counts: {
        Args: { _form_ids: string[] }
        Returns: {
          form_id: string
          total: number
        }[]
      }
      visible_form_submissions: {
        Args: { _form_id: string; _limit?: number; _offset?: number }
        Returns: {
          client_submitted_at: string
          collector_label: string
          created_at: string
          data: Json
          device_id: string
          form_id: string
          id: string
          location: Json
          status: string
          submission_type: string
          submission_uuid: string
          submitted_at: string
          synced_at: string
          updated_at: string
          user_id: string
          version: number
          within_geofence: boolean
        }[]
      }
      visible_form_submissions_for_forms: {
        Args: { _form_ids: string[]; _limit?: number; _offset?: number }
        Returns: {
          client_submitted_at: string
          created_at: string
          data: Json
          form_id: string
          id: string
          location: Json
          status: string
          submission_type: string
          submission_uuid: string
          submitted_at: string
          synced_at: string
          updated_at: string
          user_id: string
          version: number
          within_geofence: boolean
        }[]
      }
      wake_webhook_dispatcher: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      app_role: "super_admin" | "systems_admin" | "user"
      facility_type: "phc" | "secondary" | "tertiary"
      microplan_designation:
        | "state_supervisor"
        | "lga_supervisor"
        | "ward_supervisor"
        | "flhf"
        | "cdd"
        | "partner"
        | "other"
      referral_status: "initiated" | "accepted" | "declined" | "completed"
      stock_movement_type: "receipt" | "dispense" | "adjustment"
      stock_request_reason: "low" | "out"
      stock_request_status: "pending" | "approved" | "declined" | "fulfilled"
      user_designation:
        | "independent_monitor"
        | "enumerator"
        | "data_collector"
        | "electronic_data_manager"
        | "community_directed_distributor"
        | "flhf_supervisor"
        | "lga_supervisor"
        | "state_supervisor"
        | "hands_staff"
        | "cbmg_staff"
        | "cbmi_staff"
        | "sightsavers_staff"
        | "plan_intl_staff"
        | "sci_staff"
        | "other"
        | "adhoc_user"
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
      app_role: ["super_admin", "systems_admin", "user"],
      facility_type: ["phc", "secondary", "tertiary"],
      microplan_designation: [
        "state_supervisor",
        "lga_supervisor",
        "ward_supervisor",
        "flhf",
        "cdd",
        "partner",
        "other",
      ],
      referral_status: ["initiated", "accepted", "declined", "completed"],
      stock_movement_type: ["receipt", "dispense", "adjustment"],
      stock_request_reason: ["low", "out"],
      stock_request_status: ["pending", "approved", "declined", "fulfilled"],
      user_designation: [
        "independent_monitor",
        "enumerator",
        "data_collector",
        "electronic_data_manager",
        "community_directed_distributor",
        "flhf_supervisor",
        "lga_supervisor",
        "state_supervisor",
        "hands_staff",
        "cbmg_staff",
        "cbmi_staff",
        "sightsavers_staff",
        "plan_intl_staff",
        "sci_staff",
        "other",
        "adhoc_user",
      ],
    },
  },
} as const
