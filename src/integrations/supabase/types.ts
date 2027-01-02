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
  public: {
    Tables: {
      activity_logs: {
        Row: {
          created_at: string
          detail: string
          event: string
          id: string
          ip: string | null
          suspicious: boolean
          tokens: number
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string
          event: string
          id?: string
          ip?: string | null
          suspicious?: boolean
          tokens?: number
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: string
          event?: string
          id?: string
          ip?: string | null
          suspicious?: boolean
          tokens?: number
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      agent_run_steps: {
        Row: {
          connector_id: string | null
          created_at: string
          duration_ms: number | null
          id: string
          input_json: Json | null
          kind: string
          output_json: Json | null
          run_id: string
          status: string
          step_index: number
          tool_name: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connector_id?: string | null
          created_at?: string
          duration_ms?: number | null
          id?: string
          input_json?: Json | null
          kind: string
          output_json?: Json | null
          run_id: string
          status?: string
          step_index: number
          tool_name?: string | null
          user_id: string
        }
        Update: {
          connector_id?: string | null
          created_at?: string
          duration_ms?: number | null
          id?: string
          input_json?: Json | null
          kind?: string
          output_json?: Json | null
          run_id?: string
          status?: string
          step_index?: number
          tool_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_run_steps_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_runs: {
        Row: {
          connector_ids: string[]
          created_at: string
          current_step: number
          error_message: string | null
          final_answer: string | null
          goal: string
          id: string
          lease_token: string | null
          leased_until: string | null
          max_steps: number
          operator_mind_id: string
          pending_approval: Json | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connector_ids?: string[]
          created_at?: string
          current_step?: number
          error_message?: string | null
          final_answer?: string | null
          goal: string
          id?: string
          lease_token?: string | null
          leased_until?: string | null
          max_steps?: number
          operator_mind_id?: string
          pending_approval?: Json | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connector_ids?: string[]
          created_at?: string
          current_step?: number
          error_message?: string | null
          final_answer?: string | null
          goal?: string
          id?: string
          lease_token?: string | null
          leased_until?: string | null
          max_steps?: number
          operator_mind_id?: string
          pending_approval?: Json | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_usage_events: {
        Row: {
          char_count: number
          created_at: string
          error_code: string | null
          estimated_cost_usd: number
          free_tier: boolean
          id: string
          input_tokens: number
          job_id: string
          key_id: string | null
          key_tail: string | null
          model: string
          output_tokens: number
          provider: string
          role: string
          status: string
          subject_id: string
          subject_kind: string
          subject_label: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          char_count?: number
          created_at?: string
          error_code?: string | null
          estimated_cost_usd?: number
          free_tier?: boolean
          id?: string
          input_tokens?: number
          job_id?: string
          key_id?: string | null
          key_tail?: string | null
          model?: string
          output_tokens?: number
          provider?: string
          role?: string
          status?: string
          subject_id?: string
          subject_kind?: string
          subject_label?: string
          user_id: string
        }
        Update: {
          char_count?: number
          created_at?: string
          error_code?: string | null
          estimated_cost_usd?: number
          free_tier?: boolean
          id?: string
          input_tokens?: number
          job_id?: string
          key_id?: string | null
          key_tail?: string | null
          model?: string
          output_tokens?: number
          provider?: string
          role?: string
          status?: string
          subject_id?: string
          subject_kind?: string
          subject_label?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          lang: string
          mind_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          lang?: string
          mind_id: string
          role: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          lang?: string
          mind_id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      council_bridge_status: {
        Row: {
          agent: string
          branch: string
          commit_sha: string | null
          last_seen_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent?: string
          branch?: string
          commit_sha?: string | null
          last_seen_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent?: string
          branch?: string
          commit_sha?: string | null
          last_seen_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      council_tasks: {
        Row: {
          approved_at: string | null
          commit_sha: string | null
          created_at: string
          debate_summary: string
          finished_at: string | null
          id: string
          logs: string
          release_tag: string | null
          result_summary: string | null
          started_at: string | null
          status: string
          target_branch: string
          task_prompt: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          commit_sha?: string | null
          created_at?: string
          debate_summary?: string
          finished_at?: string | null
          id?: string
          logs?: string
          release_tag?: string | null
          result_summary?: string | null
          started_at?: string | null
          status?: string
          target_branch?: string
          task_prompt: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          commit_sha?: string | null
          created_at?: string
          debate_summary?: string
          finished_at?: string | null
          id?: string
          logs?: string
          release_tag?: string | null
          result_summary?: string | null
          started_at?: string | null
          status?: string
          target_branch?: string
          task_prompt?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_room_members: {
        Row: {
          display_name: string
          id: string
          joined_at: string
          last_read_at: string
          role: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          display_name?: string
          id?: string
          joined_at?: string
          last_read_at?: string
          role?: string
          room_id: string
          user_id: string
        }
        Update: {
          display_name?: string
          id?: string
          joined_at?: string
          last_read_at?: string
          role?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_room_messages: {
        Row: {
          attachment: Json | null
          author_name: string
          body: string
          created_at: string
          id: string
          mind_id: string | null
          moderator_pending: boolean
          reply_to_id: string | null
          room_id: string
          sender_kind: string
          sender_user_id: string
          shared_url: string | null
        }
        ComputedFields: never
        Insert: {
          attachment?: Json | null
          author_name?: string
          body: string
          created_at?: string
          id?: string
          mind_id?: string | null
          moderator_pending?: boolean
          reply_to_id?: string | null
          room_id: string
          sender_kind?: string
          sender_user_id: string
          shared_url?: string | null
        }
        Update: {
          attachment?: Json | null
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          mind_id?: string | null
          moderator_pending?: boolean
          reply_to_id?: string | null
          room_id?: string
          sender_kind?: string
          sender_user_id?: string
          shared_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_room_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "chat_room_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_room_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_room_minds: {
        Row: {
          added_by: string
          created_at: string
          id: string
          mind_id: string
          mind_name: string
          role: string
          room_id: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          added_by: string
          created_at?: string
          id?: string
          mind_id: string
          mind_name?: string
          role?: string
          room_id: string
          sort?: number
        }
        Update: {
          added_by?: string
          created_at?: string
          id?: string
          mind_id?: string
          mind_name?: string
          role?: string
          room_id?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "chat_room_minds_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rooms: {
        Row: {
          active_mind_id: string | null
          avatar_path: string | null
          created_at: string
          debate_mode: string
          id: string
          invite_code: string
          invite_enabled: boolean
          kind: string
          moderator_mode: boolean
          owner_id: string
          title: string
          turn_limit: number
          turn_started_at: string | null
          turn_token: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_mind_id?: string | null
          avatar_path?: string | null
          created_at?: string
          debate_mode?: string
          id?: string
          invite_code?: string
          invite_enabled?: boolean
          kind?: string
          moderator_mode?: boolean
          owner_id: string
          title?: string
          turn_limit?: number
          turn_started_at?: string | null
          turn_token?: string | null
          updated_at?: string
        }
        Update: {
          active_mind_id?: string | null
          avatar_path?: string | null
          created_at?: string
          debate_mode?: string
          id?: string
          invite_code?: string
          invite_enabled?: boolean
          kind?: string
          moderator_mode?: boolean
          owner_id?: string
          title?: string
          turn_limit?: number
          turn_started_at?: string | null
          turn_token?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      comment_likes: {
        Row: {
          comment_id: string
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "user_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_payout_accounts: {
        Row: {
          account_holder: string
          account_number: string
          bank_name: string
          created_at: string
          qr_url: string
          stripe_links: NonNullable<Json>
          updated_at: string
          usdt_polygon_address: string
          usdt_trc20_address: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_holder?: string
          account_number?: string
          bank_name?: string
          created_at?: string
          qr_url?: string
          stripe_links?: NonNullable<Json>
          updated_at?: string
          usdt_polygon_address?: string
          usdt_trc20_address?: string
          user_id: string
        }
        Update: {
          account_holder?: string
          account_number?: string
          bank_name?: string
          created_at?: string
          qr_url?: string
          stripe_links?: NonNullable<Json>
          updated_at?: string
          usdt_polygon_address?: string
          usdt_trc20_address?: string
          user_id?: string
        }
        Relationships: []
      }
      creator_personas: {
        Row: {
          avatar_url: string | null
          bio: string
          created_at: string
          currency: string
          greeting: string
          handle: string
          id: string
          is_active: boolean
          name: string
          price: number
          social_links: NonNullable<Json>
          tags: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string
          created_at?: string
          currency?: string
          greeting?: string
          handle?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          social_links?: NonNullable<Json>
          tags?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string
          created_at?: string
          currency?: string
          greeting?: string
          handle?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          social_links?: NonNullable<Json>
          tags?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      creator_updates: {
        Row: {
          body: string
          created_at: string
          creator_user_id: string
          id: string
          kind: string
          mind_id: string | null
          project_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          creator_user_id: string
          id?: string
          kind: string
          mind_id?: string | null
          project_id: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          creator_user_id?: string
          id?: string
          kind?: string
          mind_id?: string | null
          project_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_updates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_wallets: {
        Row: {
          id: string
          is_enabled: boolean
          network: string
          updated_at: string
          user_id: string
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_enabled?: boolean
          network: string
          updated_at?: string
          user_id: string
          wallet_address: string
        }
        Update: {
          id?: string
          is_enabled?: boolean
          network?: string
          updated_at?: string
          user_id?: string
          wallet_address?: string
        }
        Relationships: []
      }
      crypto_payment_intents: {
        Row: {
          agreement_version: string
          base_amount_usd: number
          buyer_id: string
          created_at: string
          creator_id: string
          expected_token_amount: number
          expires_at: string
          id: string
          network: string
          recipient_address: string
          status: string
          target_id: string
          target_type: string
          tx_hash: string | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_version?: string
          base_amount_usd: number
          buyer_id: string
          created_at?: string
          creator_id: string
          expected_token_amount: number
          expires_at?: string
          id?: string
          network: string
          recipient_address: string
          status?: string
          target_id: string
          target_type: string
          tx_hash?: string | null
          verified_at?: string | null
        }
        Update: {
          agreement_version?: string
          base_amount_usd?: number
          buyer_id?: string
          created_at?: string
          creator_id?: string
          expected_token_amount?: number
          expires_at?: string
          id?: string
          network?: string
          recipient_address?: string
          status?: string
          target_id?: string
          target_type?: string
          tx_hash?: string | null
          verified_at?: string | null
        }
        Relationships: []
      }
      crypto_payouts: {
        Row: {
          amount: number
          attempts: number
          created_at: string
          error: string
          id: string
          kind: string
          locked_until: string | null
          network: string
          order_id: string
          recipient_user_id: string | null
          status: string
          to_address: string
          tx_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          attempts?: number
          created_at?: string
          error?: string
          id?: string
          kind: string
          locked_until?: string | null
          network: string
          order_id: string
          recipient_user_id?: string | null
          status?: string
          to_address?: string
          tx_hash?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          attempts?: number
          created_at?: string
          error?: string
          id?: string
          kind?: string
          locked_until?: string | null
          network?: string
          order_id?: string
          recipient_user_id?: string | null
          status?: string
          to_address?: string
          tx_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      featured_minds: {
        Row: {
          created_at: string
          featured_by: string | null
          mind_id: string
          note: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          featured_by?: string | null
          mind_id: string
          note?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          featured_by?: string | null
          mind_id?: string
          note?: string
          updated_at?: string
        }
        Relationships: []
      }
      graph_links: {
        Row: {
          created_at: string
          id: string
          label: string
          persona_id: string | null
          source_key: string
          target_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string
          persona_id?: string | null
          source_key: string
          target_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          persona_id?: string | null
          source_key?: string
          target_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "graph_links_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "creator_personas"
            referencedColumns: ["id"]
          },
        ]
      }
      mind_comments: {
        Row: {
          author_name: string
          body: string
          created_at: string
          id: string
          mind_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          body: string
          created_at?: string
          id?: string
          mind_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          mind_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mind_payment_orders: {
        Row: {
          agreement_accepted_at: string | null
          amount: number
          buyer_id: string
          category: string
          created_at: string
          creator_net: number
          creator_user_id: string | null
          currency: string
          id: string
          method: string
          mind_id: string
          paid_at: string | null
          plan: string
          platform_fee: number
          reference: string
          status: string
          terms_version: string
          transaction_ref: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreement_accepted_at?: string | null
          amount?: number
          buyer_id: string
          category?: string
          created_at?: string
          creator_net?: number
          creator_user_id?: string | null
          currency?: string
          id?: string
          method?: string
          mind_id: string
          paid_at?: string | null
          plan?: string
          platform_fee?: number
          reference: string
          status?: string
          terms_version?: string
          transaction_ref?: string
          updated_at?: string
        }
        Update: {
          agreement_accepted_at?: string | null
          amount?: number
          buyer_id?: string
          category?: string
          created_at?: string
          creator_net?: number
          creator_user_id?: string | null
          currency?: string
          id?: string
          method?: string
          mind_id?: string
          paid_at?: string | null
          plan?: string
          platform_fee?: number
          reference?: string
          status?: string
          terms_version?: string
          transaction_ref?: string
          updated_at?: string
        }
        Relationships: []
      }
      mind_purchases: {
        Row: {
          category: string
          created_at: string
          currency: string
          expires_at: string | null
          id: string
          mind_id: string
          payment_intent_id: string | null
          plan: string
          price: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          mind_id: string
          payment_intent_id?: string | null
          plan?: string
          price?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          mind_id?: string
          payment_intent_id?: string | null
          plan?: string
          price?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mind_purchases_payment_intent_id_fkey"
            columns: ["payment_intent_id"]
            isOneToOne: false
            referencedRelation: "crypto_payment_intents"
            referencedColumns: ["id"]
          },
        ]
      }
      mind_qa: {
        Row: {
          answer: string
          created_at: string
          id: string
          project_id: string
          question: string
          sort: number
          suggest: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string
          created_at?: string
          id?: string
          project_id: string
          question: string
          sort?: number
          suggest?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          project_id?: string
          question?: string
          sort?: number
          suggest?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mind_qa_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      mind_reviews: {
        Row: {
          author_name: string
          body: string
          created_at: string
          id: string
          mind_id: string
          paid_owner: boolean
          rating: number
          updated_at: string
          user_id: string
          verified_deployment: boolean
          video_proof_url: string | null
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          mind_id: string
          paid_owner?: boolean
          rating: number
          updated_at?: string
          user_id: string
          verified_deployment?: boolean
          video_proof_url?: string | null
        }
        Update: {
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          mind_id?: string
          paid_owner?: boolean
          rating?: number
          updated_at?: string
          user_id?: string
          verified_deployment?: boolean
          video_proof_url?: string | null
        }
        Relationships: []
      }
      mind_specs: {
        Row: {
          accuracy_score: number
          changelog_notes: string
          compatibility: string[]
          created_at: string
          id: string
          last_updated_at: string
          mind_id: string
          resolved_review_ids: string[]
          training_hours: number
          updated_at: string
          user_id: string
          verified_accuracy_score: number | null
          version: string
        }
        ComputedFields: never
        Insert: {
          accuracy_score?: number
          changelog_notes?: string
          compatibility?: string[]
          created_at?: string
          id?: string
          last_updated_at?: string
          mind_id: string
          resolved_review_ids?: string[]
          training_hours?: number
          updated_at?: string
          user_id: string
          verified_accuracy_score?: number | null
          version?: string
        }
        Update: {
          accuracy_score?: number
          changelog_notes?: string
          compatibility?: string[]
          created_at?: string
          id?: string
          last_updated_at?: string
          mind_id?: string
          resolved_review_ids?: string[]
          training_hours?: number
          updated_at?: string
          user_id?: string
          verified_accuracy_score?: number | null
          version?: string
        }
        Relationships: []
      }
      mind_vaults: {
        Row: {
          created_at: string
          id: string
          kind: string
          payload: NonNullable<Json>
          persona_id: string | null
          project_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          persona_id?: string | null
          project_id?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          persona_id?: string | null
          project_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mind_vaults_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "creator_personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mind_vaults_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      mind_versions: {
        Row: {
          branch_name: string
          created_at: string
          created_by_engine: string
          id: string
          is_active: boolean
          mind_id: string
          parent_version_id: string | null
          payload: NonNullable<Json>
          release_notes: string
          title: string
          updated_at: string
          user_id: string
          vault_id: string
          version: string
          version_num: number
        }
        ComputedFields: never
        Insert: {
          branch_name?: string
          created_at?: string
          created_by_engine?: string
          id?: string
          is_active?: boolean
          mind_id?: string
          parent_version_id?: string | null
          payload?: NonNullable<Json>
          release_notes?: string
          title?: string
          updated_at?: string
          user_id: string
          vault_id: string
          version?: string
          version_num?: number
        }
        Update: {
          branch_name?: string
          created_at?: string
          created_by_engine?: string
          id?: string
          is_active?: boolean
          mind_id?: string
          parent_version_id?: string | null
          payload?: NonNullable<Json>
          release_notes?: string
          title?: string
          updated_at?: string
          user_id?: string
          vault_id?: string
          version?: string
          version_num?: number
        }
        Relationships: [
          {
            foreignKeyName: "mind_versions_parent_version_id_fkey"
            columns: ["parent_version_id"]
            isOneToOne: false
            referencedRelation: "mind_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mind_versions_vault_id_fkey"
            columns: ["vault_id"]
            isOneToOne: false
            referencedRelation: "mind_vaults"
            referencedColumns: ["id"]
          },
        ]
      }
      mining_control: {
        Row: {
          backoff_until: string | null
          id: boolean
          mining_paused: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          backoff_until?: string | null
          id?: boolean
          mining_paused?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          backoff_until?: string | null
          id?: boolean
          mining_paused?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      mining_jobs: {
        Row: {
          ai_credential: string | null
          attempts: number
          category: string
          chunks: NonNullable<Json>
          content_kind: string
          created_at: string
          custom_instructions: string
          id: string
          last_error: string | null
          next_index: number
          persona_id: string | null
          playlist_id: string | null
          primary_focus: string
          project_id: string | null
          publish_to_feed: boolean
          queue_position: number
          results: NonNullable<Json>
          retry_after: string | null
          source_kind: string
          source_label: string
          source_url: string
          status: string
          total_chunks: number
          updated_at: string
          user_id: string
          vault_id: string | null
          video_context: string
        }
        ComputedFields: never
        Insert: {
          ai_credential?: string | null
          attempts?: number
          category?: string
          chunks?: NonNullable<Json>
          content_kind?: string
          created_at?: string
          custom_instructions?: string
          id?: string
          last_error?: string | null
          next_index?: number
          persona_id?: string | null
          playlist_id?: string | null
          primary_focus?: string
          project_id?: string | null
          publish_to_feed?: boolean
          queue_position?: number
          results?: NonNullable<Json>
          retry_after?: string | null
          source_kind?: string
          source_label?: string
          source_url: string
          status?: string
          total_chunks?: number
          updated_at?: string
          user_id: string
          vault_id?: string | null
          video_context?: string
        }
        Update: {
          ai_credential?: string | null
          attempts?: number
          category?: string
          chunks?: NonNullable<Json>
          content_kind?: string
          created_at?: string
          custom_instructions?: string
          id?: string
          last_error?: string | null
          next_index?: number
          persona_id?: string | null
          playlist_id?: string | null
          primary_focus?: string
          project_id?: string | null
          publish_to_feed?: boolean
          queue_position?: number
          results?: NonNullable<Json>
          retry_after?: string | null
          source_kind?: string
          source_label?: string
          source_url?: string
          status?: string
          total_chunks?: number
          updated_at?: string
          user_id?: string
          vault_id?: string | null
          video_context?: string
        }
        Relationships: [
          {
            foreignKeyName: "mining_jobs_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "creator_personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mining_jobs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      mining_worker_state: {
        Row: {
          cursors: NonNullable<Json>
          lease_until: string
          name: string
          phase: number
          token: string | null
        }
        ComputedFields: never
        Insert: {
          cursors?: NonNullable<Json>
          lease_until?: string
          name: string
          phase?: number
          token?: string | null
        }
        Update: {
          cursors?: NonNullable<Json>
          lease_until?: string
          name?: string
          phase?: number
          token?: string | null
        }
        Relationships: []
      }
      persona_clones: {
        Row: {
          consent: boolean
          consent_at: string | null
          created_at: string
          engine: string
          error: string | null
          id: string
          kind: string
          persona_id: string
          remote_id: string | null
          samples: NonNullable<Json>
          settings: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent?: boolean
          consent_at?: string | null
          created_at?: string
          engine?: string
          error?: string | null
          id?: string
          kind: string
          persona_id: string
          remote_id?: string | null
          samples?: NonNullable<Json>
          settings?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          consent?: boolean
          consent_at?: string | null
          created_at?: string
          engine?: string
          error?: string | null
          id?: string
          kind?: string
          persona_id?: string
          remote_id?: string | null
          samples?: NonNullable<Json>
          settings?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "persona_clones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "creator_personas"
            referencedColumns: ["id"]
          },
        ]
      }
      post_comments: {
        Row: {
          author_avatar: string | null
          author_name: string
          content: string
          created_at: string
          deleted_at: string | null
          id: string
          parent_id: string | null
          post_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_avatar?: string | null
          author_name?: string
          content: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          parent_id?: string | null
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          author_avatar?: string | null
          author_name?: string
          content?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          parent_id?: string | null
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "user_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      project_concepts: {
        Row: {
          concept: string
          content_ids: string[]
          count: number
          created_at: string
          id: string
          kind: string
          label: string
          project_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          concept: string
          content_ids?: string[]
          count?: number
          created_at?: string
          id?: string
          kind?: string
          label?: string
          project_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          concept?: string
          content_ids?: string[]
          count?: number
          created_at?: string
          id?: string
          kind?: string
          label?: string
          project_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_concepts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_content: {
        Row: {
          category: string
          created_at: string
          description: string
          duration_seconds: number | null
          emotion_timeline: NonNullable<Json>
          id: string
          kind: string
          mind_id: string
          project_id: string
          sequence_index: number
          source_type: string
          source_url: string
          tags: string[]
          thumbnail_url: string | null
          timeline: NonNullable<Json>
          title: string
          transcript: NonNullable<Json>
          updated_at: string
          user_id: string
          view_count: number
          youtube_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string
          duration_seconds?: number | null
          emotion_timeline?: NonNullable<Json>
          id?: string
          kind?: string
          mind_id?: string
          project_id: string
          sequence_index?: number
          source_type?: string
          source_url?: string
          tags?: string[]
          thumbnail_url?: string | null
          timeline?: NonNullable<Json>
          title?: string
          transcript?: NonNullable<Json>
          updated_at?: string
          user_id: string
          view_count?: number
          youtube_id?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          duration_seconds?: number | null
          emotion_timeline?: NonNullable<Json>
          id?: string
          kind?: string
          mind_id?: string
          project_id?: string
          sequence_index?: number
          source_type?: string
          source_url?: string
          tags?: string[]
          thumbnail_url?: string | null
          timeline?: NonNullable<Json>
          title?: string
          transcript?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          view_count?: number
          youtube_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_content_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_outlines: {
        Row: {
          keywords: string[]
          outline: NonNullable<Json>
          project_id: string
          updated_at: string
          user_id: string
          video_keywords: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          keywords?: string[]
          outline?: NonNullable<Json>
          project_id: string
          updated_at?: string
          user_id: string
          video_keywords?: NonNullable<Json>
        }
        Update: {
          keywords?: string[]
          outline?: NonNullable<Json>
          project_id?: string
          updated_at?: string
          user_id?: string
          video_keywords?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "project_outlines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          ai_level_default: number
          ai_level_max: number
          chat_access: string
          cover_url: string | null
          created_at: string
          creator_avatar_url: string | null
          creator_name: string
          currency: string
          description: string
          id: string
          persona_id: string | null
          plan_tiers: NonNullable<Json>
          price: number
          published: boolean
          title: string
          updated_at: string
          user_id: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          ai_level_default?: number
          ai_level_max?: number
          chat_access?: string
          cover_url?: string | null
          created_at?: string
          creator_avatar_url?: string | null
          creator_name?: string
          currency?: string
          description?: string
          id?: string
          persona_id?: string | null
          plan_tiers?: NonNullable<Json>
          price?: number
          published?: boolean
          title?: string
          updated_at?: string
          user_id: string
          view_count?: number
        }
        Update: {
          ai_level_default?: number
          ai_level_max?: number
          chat_access?: string
          cover_url?: string | null
          created_at?: string
          creator_avatar_url?: string | null
          creator_name?: string
          currency?: string
          description?: string
          id?: string
          persona_id?: string | null
          plan_tiers?: NonNullable<Json>
          price?: number
          published?: boolean
          title?: string
          updated_at?: string
          user_id?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "projects_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "creator_personas"
            referencedColumns: ["id"]
          },
        ]
      }
      robot_packages: {
        Row: {
          created_at: string
          deploy_token: string
          id: string
          mind_id: string
          package: NonNullable<Json>
          published: boolean
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deploy_token?: string
          id?: string
          mind_id: string
          package?: NonNullable<Json>
          published?: boolean
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deploy_token?: string
          id?: string
          mind_id?: string
          package?: NonNullable<Json>
          published?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      social_bookmarks: {
        Row: {
          created_at: string
          entity_id: string
          image_url: string | null
          kind: string
          project_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          image_url?: string | null
          kind: string
          project_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          image_url?: string | null
          kind?: string
          project_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          creator_id: string
          expires_at: string | null
          id: string
          payment_intent_id: string | null
          target_id: string
          target_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id: string
          expires_at?: string | null
          id?: string
          payment_intent_id?: string | null
          target_id: string
          target_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          expires_at?: string | null
          id?: string
          payment_intent_id?: string | null
          target_id?: string
          target_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_payment_intent_id_fkey"
            columns: ["payment_intent_id"]
            isOneToOne: false
            referencedRelation: "crypto_payment_intents"
            referencedColumns: ["id"]
          },
        ]
      }
      update_reads: {
        Row: {
          id: string
          read_at: string
          update_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          read_at?: string
          update_id: string
          user_id: string
        }
        Update: {
          id?: string
          read_at?: string
          update_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "update_reads_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "creator_updates"
            referencedColumns: ["id"]
          },
        ]
      }
      user_ai_keys: {
        Row: {
          api_key: string
          cooldown_until: string | null
          cost_kind: string
          created_at: string
          enabled: boolean
          endpoint: string | null
          id: string
          label: string
          model: string | null
          monthly_limit_usd: number
          provider: string
          rank: number
          spend_usd: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          api_key: string
          cooldown_until?: string | null
          cost_kind?: string
          created_at?: string
          enabled?: boolean
          endpoint?: string | null
          id?: string
          label?: string
          model?: string | null
          monthly_limit_usd?: number
          provider: string
          rank?: number
          spend_usd?: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          api_key?: string
          cooldown_until?: string | null
          cost_kind?: string
          created_at?: string
          enabled?: boolean
          endpoint?: string | null
          id?: string
          label?: string
          model?: string | null
          monthly_limit_usd?: number
          provider?: string
          rank?: number
          spend_usd?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_ai_roles: {
        Row: {
          auto_fallback: boolean
          exclusive: boolean
          id: string
          key_id: string | null
          key_tail: string | null
          provider: string
          role: string
          team_key_ids: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_fallback?: boolean
          exclusive?: boolean
          id?: string
          key_id?: string | null
          key_tail?: string | null
          provider: string
          role: string
          team_key_ids?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_fallback?: boolean
          exclusive?: boolean
          id?: string
          key_id?: string | null
          key_tail?: string | null
          provider?: string
          role?: string
          team_key_ids?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_ai_roles_key_id_fkey"
            columns: ["key_id"]
            isOneToOne: false
            referencedRelation: "user_ai_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_user_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_user_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          blocked_user_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_connectors: {
        Row: {
          allowed_tools: NonNullable<Json>
          auth_header_name: string | null
          auth_secret: string | null
          auth_type: string
          created_at: string
          enabled: boolean
          endpoint_url: string
          id: string
          kind: string
          last_error: string | null
          last_status: string
          last_tested_at: string | null
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed_tools?: NonNullable<Json>
          auth_header_name?: string | null
          auth_secret?: string | null
          auth_type?: string
          created_at?: string
          enabled?: boolean
          endpoint_url: string
          id?: string
          kind: string
          last_error?: string | null
          last_status?: string
          last_tested_at?: string | null
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allowed_tools?: NonNullable<Json>
          auth_header_name?: string | null
          auth_secret?: string | null
          auth_type?: string
          created_at?: string
          enabled?: boolean
          endpoint_url?: string
          id?: string
          kind?: string
          last_error?: string | null
          last_status?: string
          last_tested_at?: string | null
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_flags: {
        Row: {
          ban_reason: string
          banned: boolean
          created_at: string
          unlimited_quota: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ban_reason?: string
          banned?: boolean
          created_at?: string
          unlimited_quota?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          ban_reason?: string
          banned?: boolean
          created_at?: string
          unlimited_quota?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_posts: {
        Row: {
          author_avatar: string | null
          author_name: string
          body: string
          created_at: string
          id: string
          media_kind: string
          media_path: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_avatar?: string | null
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          media_kind?: string
          media_path?: string | null
          user_id: string
        }
        Update: {
          author_avatar?: string | null
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          media_kind?: string
          media_path?: string | null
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
      user_stories: {
        Row: {
          author_avatar: string | null
          author_name: string
          caption: string
          created_at: string
          expires_at: string
          id: string
          is_featured: boolean
          media_kind: string
          media_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_avatar?: string | null
          author_name?: string
          caption?: string
          created_at?: string
          expires_at?: string
          id?: string
          is_featured?: boolean
          media_kind?: string
          media_path: string
          user_id: string
        }
        Update: {
          author_avatar?: string | null
          author_name?: string
          caption?: string
          created_at?: string
          expires_at?: string
          id?: string
          is_featured?: boolean
          media_kind?: string
          media_path?: string
          user_id?: string
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          created_at: string
          id: string
          subscriber_id: string
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          subscriber_id: string
          target_user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          subscriber_id?: string
          target_user_id?: string
        }
        Relationships: []
      }
      viewer_brains: {
        Row: {
          created_at: string
          creator_user_id: string | null
          id: string
          last_seen_at: string | null
          mind_id: string
          payload: NonNullable<Json>
          project_id: string | null
          sessions: number
          shared_with_creator: boolean
          talk_seconds: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_user_id?: string | null
          id?: string
          last_seen_at?: string | null
          mind_id: string
          payload?: NonNullable<Json>
          project_id?: string | null
          sessions?: number
          shared_with_creator?: boolean
          talk_seconds?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          creator_user_id?: string | null
          id?: string
          last_seen_at?: string | null
          mind_id?: string
          payload?: NonNullable<Json>
          project_id?: string | null
          sessions?: number
          shared_with_creator?: boolean
          talk_seconds?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "viewer_brains_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      viewer_signals: {
        Row: {
          body: string
          created_at: string
          creator_reply: string | null
          creator_user_id: string | null
          id: string
          kind: string
          mind_id: string
          read_by_creator: boolean
          status: string
          topic: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          creator_reply?: string | null
          creator_user_id?: string | null
          id?: string
          kind: string
          mind_id: string
          read_by_creator?: boolean
          status?: string
          topic?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          creator_reply?: string | null
          creator_user_id?: string | null
          id?: string
          kind?: string
          mind_id?: string
          read_by_creator?: boolean
          status?: string
          topic?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_room_friend: {
        Args: { _friend: string; _room: string }
        Returns: undefined
      }
      allocate_crypto_intent: {
        Args: {
          _address: string
          _buyer: string
          _creator: string
          _network: string
          _target_id: string
          _target_type: string
          _tokens: number
          _usd: number
        }
        Returns: {
          agreement_version: string
          base_amount_usd: number
          buyer_id: string
          created_at: string
          creator_id: string
          expected_token_amount: number
          expires_at: string
          id: string
          network: string
          recipient_address: string
          status: string
          target_id: string
          target_type: string
          tx_hash: string | null
          verified_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "crypto_payment_intents"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      api_monthly_key_usage: {
        Args: { p_owner: string; p_keys: string[] }
        Returns: { key_id: string; estimated_cost: number; calls: number }[]
      }
      block_user: { Args: { _other: string }; Returns: boolean }
      cancel_my_queued_mining: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      claim_agent_run_lease: {
        Args: {
          _lease_seconds?: number
          _lease_token: string
          _run_id: string
          _user_id: string
        }
        Returns: {
          connector_ids: string[]
          created_at: string
          current_step: number
          error_message: string | null
          final_answer: string | null
          goal: string
          id: string
          lease_token: string | null
          leased_until: string | null
          max_steps: number
          operator_mind_id: string
          pending_approval: Json | null
          status: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "agent_runs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_mining_jobs_batch: {
        Args: { p_limit?: number; p_stale_minutes?: number }
        Returns: {
          id: string
          updated_at: string
        }[]
      }
      claim_mining_worker: {
        Args: { p_token: string }
        Returns: {
          cursors: NonNullable<Json>
          lease_until: string
          name: string
          phase: number
          token: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "mining_worker_state"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_room_turn: {
        Args: { _message: string; _mind: string; _room: string }
        Returns: string
      }
      complete_room_question: {
        Args: { _message: string; _room: string }
        Returns: undefined
      }
      confirm_crypto_intent: {
        Args: { _intent_id: string; _paid_at: string; _tx_hash: string }
        Returns: {
          created_at: string
          creator_id: string
          expires_at: string | null
          id: string
          payment_intent_id: string | null
          target_id: string
          target_type: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "subscriptions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finish_room_turn: {
        Args: {
          _body?: string
          _message: string
          _room: string
          _token: string
        }
        Returns: undefined
      }
      get_entity_photo_urls: {
        Args: { _id: string; _kind: string }
        Returns: string[]
      }
      get_mining_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          backoff_until: string
          mining_paused: boolean
        }[]
      }
      get_public_account_handles: { Args: { _ids: string[] }; Returns: Json }
      get_published_mind_package: {
        Args: { _token: string }
        Returns: {
          mind_id: string
          package: Json
          title: string
          updated_at: string
        }[]
      }
      get_social_connections: {
        Args: { _account_id: string; _direction: string; _search?: string }
        Returns: Json
      }
      get_social_page: { Args: { _key: string; _kind: string }; Returns: Json }
      get_social_page_batch: {
        Args: { _key: string; _kind: string; _offset?: number }
        Returns: Json
      }
      get_valid_room_mind_ids: {
        Args: { _room_ids: string[] }
        Returns: {
          mind_id: string
          room_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_banned: { Args: { _user_id: string }; Returns: boolean }
      claim_council_task: { Args: never; Returns: string | null }
      is_council_founder: { Args: never; Returns: boolean }
      is_mutual: { Args: { _a: string; _b: string }; Returns: boolean }
      is_room_admin: {
        Args: { _room: string; _user: string }
        Returns: boolean
      }
      is_room_member: {
        Args: { _room: string; _user: string }
        Returns: boolean
      }
      join_room_by_code: {
        Args: { _code: string; _name: string }
        Returns: string
      }
      mind_owner_id: { Args: { _mind_id: string }; Returns: string }
      mining_completed_sources: {
        Args: {
          p_owner: string
          p_persona: string
          p_project: string
          p_urls: string[]
        }
        Returns: {
          url: string
          vault_id: string
        }[]
      }
      my_duplicate_persona_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      open_dm: { Args: { _other: string }; Returns: string }
      persona_handle_taken: {
        Args: { _exclude_id?: string; _handle: string }
        Returns: boolean
      }
      rename_mind_branch: {
        Args: { _branch_name: string; _version_id: string }
        Returns: boolean
      }
      rollback_mind_version: {
        Args: { _version_id: string }
        Returns: {
          vault_id: string
          version: string
        }[]
      }
      save_mind_branch: {
        Args: {
          _branch_name?: string
          _engine?: string
          _mind_id?: string
          _parent_version_id?: string
          _payload: Json
          _release_notes?: string
          _title: string
          _vault_id: string
        }
        Returns: {
          version: string
          version_id: string
          version_num: number
        }[]
      }
      save_mind_version: {
        Args: {
          _mind_id?: string
          _payload: Json
          _release_notes?: string
          _title: string
          _vault_id: string
        }
        Returns: {
          vault_id: string
          version: string
          version_id: string
          version_num: number
        }[]
      }
      search_visible_entities: {
        Args: { _kind?: string; _offset?: number; _query: string }
        Returns: {
          avatar: string
          id: string
          kind: string
          project_id: string
          subtitle: string
          tags: string[]
          title: string
          url: string
          views: number
          youtube_id: string
        }[]
      }
      set_mining_paused: { Args: { _paused: boolean }; Returns: boolean }
      set_room_member_role: {
        Args: { _member: string; _role: string }
        Returns: boolean
      }
      swap_project_content_sequence: {
        Args: { _content_id: string; _direction: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
