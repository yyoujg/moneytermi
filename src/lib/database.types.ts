export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '12';
  };
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          guest_token: string;
          toss_anonymous_key: string | null;
          auth_id: string | null;
          nickname: string;
          email: string | null;
          is_guest: boolean;
          league_tier: string;
          league_stage: number;
          points: number;
          xp: number;
          boost_until: string | null;
          quiz_combo: number;
          emoji: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          guest_token?: string;
          toss_anonymous_key?: string | null;
          auth_id?: string | null;
          nickname?: string;
          email?: string | null;
          is_guest?: boolean;
          league_tier?: string;
          league_stage?: number;
          points?: number;
          quiz_combo?: number;
          emoji?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          guest_token?: string;
          toss_anonymous_key?: string | null;
          auth_id?: string | null;
          nickname?: string;
          email?: string | null;
          is_guest?: boolean;
          league_tier?: string;
          league_stage?: number;
          points?: number;
          quiz_combo?: number;
          emoji?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      dialogue_study_progress: {
        Row: { user_id: string; course_id: string; word_id: number; completed_at: string };
        Insert: { user_id: string; course_id: string; word_id: number; completed_at?: string };
        Update: never;
        Relationships: [];
      };
      word_progress: {
        Row: {
          id: string;
          user_id: string;
          word_id: number;
          status: 'known' | 'unknown';
          updated_at: string;
          ease: number;
          interval_d: number;
          reps: number;
          due_date: string;
          last_grade: number | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          word_id: number;
          status: 'known' | 'unknown';
          updated_at?: string;
          ease?: number;
          interval_d?: number;
          reps?: number;
          due_date?: string;
          last_grade?: number | null;
        };
        Update: {
          status?: 'known' | 'unknown';
          updated_at?: string;
          ease?: number;
          interval_d?: number;
          reps?: number;
          due_date?: string;
          last_grade?: number | null;
        };
        Relationships: [];
      };
      daily_missions: {
        Row: {
          id: string;
          user_id: string;
          mission_id: string;
          date: string;
          slot: number;
          current: number;
          is_rewarded: boolean;
        };
        Insert: {
          id?: string;
          user_id: string;
          mission_id: string;
          date?: string;
          slot?: number;
          current?: number;
          is_rewarded?: boolean;
        };
        Update: {
          current?: number;
          is_rewarded?: boolean;
        };
        Relationships: [];
      };
      period_mission_rewards: {
        Row: {
          user_id: string;
          mission_id: string;
          period_start: string;
          xp: number;
          claimed_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      mission_defs: {
        Row: {
          mission_id: string;
          title: string;
          target: number;
          reward: number;
          sort_order: number;
          active: boolean;
        };
        Insert: {
          mission_id: string;
          title: string;
          target: number;
          reward: number;
          sort_order?: number;
          active?: boolean;
        };
        Update: {
          title?: string;
          target?: number;
          reward?: number;
          sort_order?: number;
          active?: boolean;
        };
        Relationships: [];
      };
      attendance: {
        Row: {
          id: string;
          user_id: string;
          date: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          date?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          date?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      words: {
        Row: {
          id: number;
          word: string;
          meaning: string;
          detailed_meaning: string;
          news_example: string;
          learning_example: string | null;
          hint: string;
          difficulty: number;
          related_words: string[] | null;
          visuals: Json | null;
          sources: string[] | null;
        };
        Insert: {
          id: number;
          word: string;
          meaning: string;
          detailed_meaning: string;
          news_example: string;
          learning_example?: string | null;
          hint: string;
          difficulty?: number;
          related_words?: string[] | null;
          visuals?: Json | null;
          sources?: string[] | null;
        };
        Update: {
          id?: number;
          word?: string;
          meaning?: string;
          detailed_meaning?: string;
          news_example?: string;
          learning_example?: string | null;
          hint?: string;
          difficulty?: number;
          related_words?: string[] | null;
          visuals?: Json | null;
          sources?: string[] | null;
        };
        Relationships: [];
      };
      courses: {
        Row: {
          id: string;
          level: string;
          title: string;
          description: string;
          category: string;
          sort_order: number;
        };
        Insert: {
          id: string;
          level: string;
          title: string;
          description: string;
          category: string;
          sort_order?: number;
        };
        Update: {
          id?: string;
          level?: string;
          title?: string;
          description?: string;
          category?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      course_words: {
        Row: {
          course_id: string;
          word_id: number;
          position: number;
        };
        Insert: {
          course_id: string;
          word_id: number;
          position: number;
        };
        Update: {
          course_id?: string;
          word_id?: number;
          position?: number;
        };
        Relationships: [];
      };
      league_tiers: {
        Row: {
          id: number;
          name: string;
        };
        Insert: {
          id: number;
          name: string;
        };
        Update: {
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      league_rankings: {
        Row: {
          id: string;
          nickname: string;
          emoji: string;
          points: number;
          league_tier: string;
          rank: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      get_learning_navigation_index: { Args: Record<PropertyKey, never>; Returns: Json };
      get_learning_course_catalog: {
        Args: Record<PropertyKey, never>;
        Returns: { id: string; title: string; category: string; level: string; word_count: number }[];
      };
      get_learning_course_word_index: {
        Args: { p_course_id: string };
        Returns: Json;
      };
      get_learning_word_detail: {
        Args: { p_word_id: number };
        Returns: Json;
      };
      get_tesat_course_word_index: {
        Args: { p_course_id: string };
        Returns: Json;
      };
      get_tesat_word_detail: {
        Args: { p_course_id: string; p_word_id: number };
        Returns: Json;
      };
      get_tesat_course_catalog: {
        Args: Record<PropertyKey, never>;
        Returns: { id: string; title: string; category: string; word_count: number }[];
      };
      get_tesat_course_content: {
        Args: { p_course_id: string };
        Returns: Json;
      };
      link_guest_to_auth: {
        Args: {
          p_guest_token: string;
          p_auth_user_id: string;
          p_email: string;
        };
        Returns: undefined;
      };
      resolve_profile_by_toss_key: {
        Args: {
          p_toss_key: string;
          p_guest_token?: string | null;
          p_referrer?: string | null;
        };
        Returns: {
          out_id: string;
          out_guest_token: string;
          out_nickname: string;
          out_is_guest: boolean;
          out_league_tier: string;
        }[];
      };
      submit_quiz_answer: {
        Args: {
          p_word_id: number;
          p_answer: string;
          p_mode: 'mc' | 'typed';
          p_used_hint?: boolean;
          p_session_start?: boolean;
        };
        Returns: {
          correct: boolean;
          earned: number;
          combo: number;
          points: number;
          xp: number;
          m3_current: number;
          capped?: boolean;   // migration_economy_hardening_2 이후
        };
      };
      submit_quiz_answer_once: {
        Args: {
          p_word_id: number;
          p_answer: string;
          p_mode: 'mc' | 'typed';
          p_used_hint: boolean;
          p_session_start: boolean;
          p_request_id: string;
        };
        Returns: {
          correct: boolean;
          earned: number;
          combo: number;
          points: number;
          xp: number;
          m3_current: number;
          capped: boolean;
        };
      };
      spend_points: {
        Args: {
          p_amount: number;
          p_reason?: string;
        };
        Returns: {
          points: number;
          reason: string;
        };
      };
      buy_energy_refill_once: {
        Args: {
          p_idempotency_key: string;
        };
        Returns: {
          points: number;
          cost: number;
          reason: 'energy_refill';
          idempotent: boolean;
        };
      };
      claim_first_lesson: {
        Args: { p_course_id: string };
        Returns: boolean;
      };
      buy_boost: {
        Args: Record<string, never>;
        Returns: {
          points: number;
          boost_until: string;
        };
      };
      leaderboard_top: {
        Args: {
          p_limit?: number;
        };
        Returns: {
          rank: number;
          nickname: string;
          emoji: string;
          points: number;
          is_me: boolean;
        }[];
      };
      my_league_rank: {
        Args: Record<string, never>;
        Returns: {
          rank: number | null;
          total: number;
          points: number;
          week_start: string;
        };
      };
      claim_mission_reward: {
        Args: {
          p_mission_id: string;
          p_date?: string;
        };
        Returns: {
          points: number;
          xp?: number;       // migration_economy_hardening_1 이후
          reward?: number;
        };
      };
      checkin: {
        Args: {
          p_date?: string;
        };
        Returns: {
          ok: boolean;
        };
      };
      claim_referral_reward: {
        Args: {
          p_reward_amount: number;
          p_reward_unit?: string;
        };
        Returns: {
          points: number;
          credited: number;
        };
      };
      claim_ad_reward: {
        Args: {
          p_reward_amount: number;
          p_reward_unit?: string;
        };
        Returns: {
          points: number;
          credited: number;
        };
      };
      claim_promotion_reward: {
        Args: {
          p_reward_amount: number;
        };
        Returns: {
          points: number;
          credited: number;
        };
      };
      claim_period_mission: {
        Args: { p_mission_id: string };
        Returns: { xp: number; reward: number; period_start: string };
      };
      settle_league: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      is_nickname_taken: {
        Args: {
          p_nickname: string;
          p_exclude_id: string;
        };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
