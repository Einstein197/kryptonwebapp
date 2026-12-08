// Hand-written to match supabase/migrations/20261112145506_init_schema.sql
// and supabase/migrations/20261113192637_farm_schema.sql.
// Regenerate with `npx supabase gen types typescript --local` once the
// project is linked, and keep this file as the fallback shape either way.

export interface Database {
  __InternalSupabase: {
    PostgrestVersion: "13";
  };
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          telegram_id: number;
          telegram_username: string | null;
          first_name: string;
          last_name: string | null;
          language_code: string | null;
          is_premium: boolean;
          photo_url: string | null;
          balance_sats: number;
          created_at: string;
          last_login_at: string;
        };
        Insert: {
          id?: string;
          telegram_id: number;
          telegram_username?: string | null;
          first_name?: string;
          last_name?: string | null;
          language_code?: string | null;
          is_premium?: boolean;
          photo_url?: string | null;
          balance_sats?: number;
          created_at?: string;
          last_login_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["users"]["Insert"]>;
        Relationships: [];
      };
      ad_views: {
        Row: {
          id: number;
          user_id: string;
          reward_sats: number;
          viewed_at: string;
        };
        Insert: {
          id?: number;
          user_id: string;
          reward_sats?: number;
          viewed_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["ad_views"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "ad_views_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      feed_types: {
        Row: {
          id: string;
          name: string;
          craft_cost_coins: number;
          craft_seconds: number;
          output_amount: number;
          animal_products_required: number;
          emoji: string;
          recipe_crop_id: string | null;
          recipe_crop_quantity: number;
        };
        Insert: {
          id: string;
          name: string;
          craft_cost_coins: number;
          craft_seconds: number;
          output_amount: number;
          animal_products_required?: number;
          emoji?: string;
          recipe_crop_id?: string | null;
          recipe_crop_quantity?: number;
        };
        Update: Partial<Database["public"]["Tables"]["feed_types"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "feed_types_recipe_crop_id_fkey";
            columns: ["recipe_crop_id"];
            isOneToOne: false;
            referencedRelation: "crop_types";
            referencedColumns: ["id"];
          },
        ];
      };
      crop_types: {
        Row: {
          id: string;
          name: string;
          emoji: string;
          base_cost_coins: number;
          base_sell_coins: number;
          grow_seconds: number;
          xp_reward: number;
          level_required: number;
          is_gamble: boolean;
          wither_chance: number;
        };
        Insert: {
          id: string;
          name: string;
          emoji: string;
          base_cost_coins: number;
          base_sell_coins: number;
          grow_seconds: number;
          xp_reward: number;
          level_required: number;
          is_gamble?: boolean;
          wither_chance?: number;
        };
        Update: Partial<Database["public"]["Tables"]["crop_types"]["Insert"]>;
        Relationships: [];
      };
      animal_types: {
        Row: {
          id: string;
          name: string;
          emoji: string;
          base_cost_coins: number;
          feed_type_id: string;
          feed_amount_per_cycle: number;
          cooldown_seconds: number;
          product_name: string;
          product_sell_coins: number;
          level_required: number;
          crafted_product_name: string;
          crafted_product_emoji: string;
          xp_reward: number;
        };
        Insert: {
          id: string;
          name: string;
          emoji: string;
          base_cost_coins: number;
          feed_type_id: string;
          feed_amount_per_cycle: number;
          cooldown_seconds: number;
          product_name: string;
          product_sell_coins: number;
          level_required: number;
          crafted_product_name: string;
          crafted_product_emoji: string;
          xp_reward: number;
        };
        Update: Partial<Database["public"]["Tables"]["animal_types"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "animal_types_feed_type_id_fkey";
            columns: ["feed_type_id"];
            isOneToOne: false;
            referencedRelation: "feed_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_states: {
        Row: {
          user_id: string;
          coins: number;
          xp: number;
          level: number;
          grid_size: number;
          water_amount: number;
          water_capacity: number;
          well_level: number;
          well_storage_level: number;
          well_last_collected_at: string;
          silo_capacity: number;
          has_seen_tutorial: boolean;
          avatar_emoji: string;
          lifetime_harvests: number;
          lifetime_animal_collects: number;
          lifetime_crafts_collected: number;
          lifetime_export_deliveries: number;
          lifetime_export_quantity: number;
          lifetime_fruit_collected: number;
          lifetime_fruit_crafted_collected: number;
          lifetime_market_trades_completed: number;
          has_golden_harvest: boolean;
          battle_pass_xp: number;
          battle_pass_season: number;
          theme_id: string;
          adsgram_demo_checked: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          coins?: number;
          xp?: number;
          level?: number;
          grid_size?: number;
          water_amount?: number;
          water_capacity?: number;
          well_level?: number;
          well_storage_level?: number;
          well_last_collected_at?: string;
          avatar_emoji?: string;
          silo_capacity?: number;
          has_seen_tutorial?: boolean;
          lifetime_harvests?: number;
          lifetime_animal_collects?: number;
          lifetime_crafts_collected?: number;
          lifetime_export_deliveries?: number;
          lifetime_export_quantity?: number;
          lifetime_fruit_collected?: number;
          lifetime_fruit_crafted_collected?: number;
          lifetime_market_trades_completed?: number;
          has_golden_harvest?: boolean;
          battle_pass_xp?: number;
          battle_pass_season?: number;
          theme_id?: string;
          adsgram_demo_checked?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["farm_states"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_states_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_tiles: {
        Row: {
          id: number;
          user_id: string;
          tile_index: number;
          crop_id: string | null;
          planted_at: string | null;
          watered_at: string | null;
          pvp_locked_until: string | null;
        };
        Insert: {
          id?: number;
          user_id: string;
          tile_index: number;
          crop_id?: string | null;
          planted_at?: string | null;
          watered_at?: string | null;
          pvp_locked_until?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["farm_tiles"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_tiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "farm_tiles_crop_id_fkey";
            columns: ["crop_id"];
            isOneToOne: false;
            referencedRelation: "crop_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_silo: {
        Row: {
          user_id: string;
          crop_id: string;
          quality: "normal" | "good" | "excellent" | "golden";
          quantity: number;
        };
        Insert: {
          user_id: string;
          crop_id: string;
          quality: "normal" | "good" | "excellent" | "golden";
          quantity?: number;
        };
        Update: Partial<Database["public"]["Tables"]["farm_silo"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_silo_crop_id_fkey";
            columns: ["crop_id"];
            isOneToOne: false;
            referencedRelation: "crop_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_animals: {
        Row: {
          id: number;
          user_id: string;
          slot_index: number;
          animal_type_id: string;
          fed_at: string | null;
          ready_at: string | null;
          acquired_at: string;
        };
        Insert: {
          id?: number;
          user_id: string;
          slot_index: number;
          animal_type_id: string;
          fed_at?: string | null;
          ready_at?: string | null;
          acquired_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["farm_animals"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_animals_animal_type_id_fkey";
            columns: ["animal_type_id"];
            isOneToOne: false;
            referencedRelation: "animal_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_feed_stock: {
        Row: {
          user_id: string;
          feed_type_id: string;
          quantity: number;
        };
        Insert: {
          user_id: string;
          feed_type_id: string;
          quantity?: number;
        };
        Update: Partial<Database["public"]["Tables"]["farm_feed_stock"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_feed_stock_feed_type_id_fkey";
            columns: ["feed_type_id"];
            isOneToOne: false;
            referencedRelation: "feed_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_animal_products: {
        Row: {
          user_id: string;
          animal_type_id: string;
          quantity: number;
        };
        Insert: {
          user_id: string;
          animal_type_id: string;
          quantity?: number;
        };
        Update: Partial<Database["public"]["Tables"]["farm_animal_products"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_animal_products_animal_type_id_fkey";
            columns: ["animal_type_id"];
            isOneToOne: false;
            referencedRelation: "animal_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_product_crafts: {
        Row: {
          user_id: string;
          animal_type_id: string;
          started_at: string;
          ready_at: string;
        };
        Insert: {
          user_id: string;
          animal_type_id: string;
          started_at: string;
          ready_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["farm_product_crafts"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_product_crafts_animal_type_id_fkey";
            columns: ["animal_type_id"];
            isOneToOne: false;
            referencedRelation: "animal_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_crafted_products: {
        Row: {
          user_id: string;
          animal_type_id: string;
          quantity: number;
        };
        Insert: {
          user_id: string;
          animal_type_id: string;
          quantity?: number;
        };
        Update: Partial<Database["public"]["Tables"]["farm_crafted_products"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_crafted_products_animal_type_id_fkey";
            columns: ["animal_type_id"];
            isOneToOne: false;
            referencedRelation: "animal_types";
            referencedColumns: ["id"];
          },
        ];
      };
      daily_challenge_types: {
        Row: {
          id: string;
          name: string;
          emoji: string;
          target_type: string;
          target_value: number;
          reward_coins: number;
          reward_xp: number;
          sort_order: number;
        };
        Insert: {
          id: string;
          name: string;
          emoji: string;
          target_type: string;
          target_value: number;
          reward_coins: number;
          reward_xp?: number;
          sort_order: number;
        };
        Update: Partial<Database["public"]["Tables"]["daily_challenge_types"]["Insert"]>;
        Relationships: [];
      };
      farm_daily_challenge_progress: {
        Row: {
          user_id: string;
          challenge_id: string;
          challenge_day: string;
          progress: number;
          claimed: boolean;
        };
        Insert: {
          user_id: string;
          challenge_id: string;
          challenge_day: string;
          progress?: number;
          claimed?: boolean;
        };
        Update: Partial<Database["public"]["Tables"]["farm_daily_challenge_progress"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_daily_challenge_progress_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "daily_challenge_types";
            referencedColumns: ["id"];
          },
        ];
      };
      milestones: {
        Row: {
          id: string;
          track: string;
          tier: number;
          name: string;
          emoji: string;
          target_type: string;
          target_value: number;
          reward_coins: number;
        };
        Insert: {
          id: string;
          track: string;
          tier: number;
          name: string;
          emoji: string;
          target_type: string;
          target_value: number;
          reward_coins: number;
        };
        Update: Partial<Database["public"]["Tables"]["milestones"]["Insert"]>;
        Relationships: [];
      };
      farm_milestones_claimed: {
        Row: {
          user_id: string;
          milestone_id: string;
          claimed_at: string;
        };
        Insert: {
          user_id: string;
          milestone_id: string;
          claimed_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["farm_milestones_claimed"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_milestones_claimed_milestone_id_fkey";
            columns: ["milestone_id"];
            isOneToOne: false;
            referencedRelation: "milestones";
            referencedColumns: ["id"];
          },
        ];
      };
      battle_pass_subscriptions: {
        Row: {
          user_id: string;
          status: "none" | "active" | "cancelled" | "expired";
          current_period_end: string | null;
          telegram_charge_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          status?: "none" | "active" | "cancelled" | "expired";
          current_period_end?: string | null;
          telegram_charge_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["battle_pass_subscriptions"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "battle_pass_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      stars_purchases: {
        Row: {
          id: number;
          user_id: string;
          product: "battle_pass" | "buy_coins" | "ad_boost";
          action: string | null;
          stars_amount: number;
          status: "pending" | "processing" | "completed" | "failed";
          payload: Record<string, unknown>;
          telegram_charge_id: string | null;
          error: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: number;
          user_id: string;
          product: "battle_pass" | "buy_coins" | "ad_boost";
          action?: string | null;
          stars_amount: number;
          status?: "pending" | "processing" | "completed" | "failed";
          payload?: Record<string, unknown>;
          telegram_charge_id?: string | null;
          error?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["stars_purchases"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "stars_purchases_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      pending_ad_rewards: {
        Row: {
          id: string;
          user_id: string;
          telegram_id: number;
          reward_type: "revive_tile" | "refill_water" | "instant_finish" | "earn_coins" | "double_claim_reward";
          payload: Record<string, unknown>;
          status: "pending" | "consumed";
          created_at: string;
          expires_at: string;
          consumed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          telegram_id: number;
          reward_type: "revive_tile" | "refill_water" | "instant_finish" | "earn_coins" | "double_claim_reward";
          payload?: Record<string, unknown>;
          status?: "pending" | "consumed";
          created_at?: string;
          expires_at?: string;
          consumed_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["pending_ad_rewards"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "pending_ad_rewards_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_themes: {
        Row: {
          id: string;
          name: string;
          emoji: string;
          cost_coins: number;
        };
        Insert: {
          id: string;
          name: string;
          emoji: string;
          cost_coins?: number;
        };
        Update: Partial<Database["public"]["Tables"]["farm_themes"]["Insert"]>;
        Relationships: [];
      };
      farm_owned_themes: {
        Row: {
          user_id: string;
          theme_id: string;
          bought_at: string;
        };
        Insert: {
          user_id: string;
          theme_id: string;
          bought_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["farm_owned_themes"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_owned_themes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "farm_owned_themes_theme_id_fkey";
            columns: ["theme_id"];
            isOneToOne: false;
            referencedRelation: "farm_themes";
            referencedColumns: ["id"];
          },
        ];
      };
      tree_types: {
        Row: {
          id: string;
          name: string;
          emoji: string;
          base_cost_coins: number;
          level_required: number;
          regrow_seconds: number;
          fruit_sell_coins: number;
          xp_reward: number;
          crafted_product_name: string;
          crafted_product_emoji: string;
        };
        Insert: {
          id: string;
          name: string;
          emoji: string;
          base_cost_coins: number;
          level_required: number;
          regrow_seconds: number;
          fruit_sell_coins: number;
          xp_reward: number;
          crafted_product_name: string;
          crafted_product_emoji: string;
        };
        Update: Partial<Database["public"]["Tables"]["tree_types"]["Insert"]>;
        Relationships: [];
      };
      farm_orchard_trees: {
        Row: {
          id: number;
          user_id: string;
          slot_index: number;
          tree_type_id: string;
          planted_at: string;
          ready_at: string;
          removal_started_at: string | null;
        };
        Insert: {
          id?: number;
          user_id: string;
          slot_index: number;
          tree_type_id: string;
          planted_at?: string;
          ready_at: string;
          removal_started_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["farm_orchard_trees"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_orchard_trees_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "farm_orchard_trees_tree_type_id_fkey";
            columns: ["tree_type_id"];
            isOneToOne: false;
            referencedRelation: "tree_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_fruit_stock: {
        Row: {
          user_id: string;
          tree_type_id: string;
          quantity: number;
        };
        Insert: {
          user_id: string;
          tree_type_id: string;
          quantity?: number;
        };
        Update: Partial<Database["public"]["Tables"]["farm_fruit_stock"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_fruit_stock_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "farm_fruit_stock_tree_type_id_fkey";
            columns: ["tree_type_id"];
            isOneToOne: false;
            referencedRelation: "tree_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_fruit_crafts: {
        Row: {
          user_id: string;
          tree_type_id: string;
          started_at: string;
          ready_at: string;
        };
        Insert: {
          user_id: string;
          tree_type_id: string;
          started_at: string;
          ready_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["farm_fruit_crafts"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_fruit_crafts_tree_type_id_fkey";
            columns: ["tree_type_id"];
            isOneToOne: false;
            referencedRelation: "tree_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_crafted_fruit_products: {
        Row: {
          user_id: string;
          tree_type_id: string;
          quantity: number;
        };
        Insert: {
          user_id: string;
          tree_type_id: string;
          quantity?: number;
        };
        Update: Partial<Database["public"]["Tables"]["farm_crafted_fruit_products"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_crafted_fruit_products_tree_type_id_fkey";
            columns: ["tree_type_id"];
            isOneToOne: false;
            referencedRelation: "tree_types";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_vehicles: {
        Row: {
          id: string;
          name: string;
          emoji: string;
          cost_coins: number;
          cargo_capacity: number;
          level_required: number;
          cooldown_seconds: number;
        };
        Insert: {
          id: string;
          name: string;
          emoji: string;
          cost_coins: number;
          cargo_capacity: number;
          level_required: number;
          cooldown_seconds?: number;
        };
        Update: Partial<Database["public"]["Tables"]["farm_vehicles"]["Insert"]>;
        Relationships: [];
      };
      farm_owned_vehicles: {
        Row: {
          user_id: string;
          vehicle_id: string;
          bought_at: string;
          last_contributed_at: string | null;
        };
        Insert: {
          user_id: string;
          vehicle_id: string;
          bought_at?: string;
          last_contributed_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["farm_owned_vehicles"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_owned_vehicles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "farm_owned_vehicles_vehicle_id_fkey";
            columns: ["vehicle_id"];
            isOneToOne: false;
            referencedRelation: "farm_vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      export_orders: {
        Row: {
          id: number;
          country_name: string;
          crop_id: string;
          target_quantity: number;
          total_contributed: number;
          status: "open" | "closed";
          opened_at: string;
          closes_at: string;
        };
        Insert: {
          id?: number;
          country_name: string;
          crop_id: string;
          target_quantity: number;
          total_contributed?: number;
          status?: "open" | "closed";
          opened_at?: string;
          closes_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["export_orders"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "export_orders_crop_id_fkey";
            columns: ["crop_id"];
            isOneToOne: false;
            referencedRelation: "crop_types";
            referencedColumns: ["id"];
          },
        ];
      };
      export_contributions: {
        Row: {
          order_id: number;
          user_id: string;
          quantity: number;
          rewarded_coins: number;
          rewarded_xp: number;
          contributed_at: string;
        };
        Insert: {
          order_id: number;
          user_id: string;
          quantity: number;
          rewarded_coins: number;
          rewarded_xp: number;
          contributed_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["export_contributions"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "export_contributions_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "export_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "export_contributions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      export_contribution_log: {
        Row: {
          id: number;
          user_id: string;
          quantity: number;
          contributed_at: string;
        };
        Insert: {
          id?: number;
          user_id: string;
          quantity: number;
          contributed_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["export_contribution_log"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "export_contribution_log_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      export_daily_leaderboard_processed: {
        Row: { reward_day: string };
        Insert: { reward_day: string };
        Update: Partial<Database["public"]["Tables"]["export_daily_leaderboard_processed"]["Insert"]>;
        Relationships: [];
      };
      export_daily_leaderboard_payouts: {
        Row: {
          reward_day: string;
          rank: number;
          user_id: string;
          quantity: number;
          coins: number;
          xp: number;
        };
        Insert: {
          reward_day: string;
          rank: number;
          user_id: string;
          quantity: number;
          coins: number;
          xp: number;
        };
        Update: Partial<Database["public"]["Tables"]["export_daily_leaderboard_payouts"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "export_daily_leaderboard_payouts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      battle_pass_tiers: {
        Row: {
          tier: number;
          xp_required: number;
          free_reward_coins: number;
          premium_reward_coins: number;
        };
        Insert: {
          tier: number;
          xp_required: number;
          free_reward_coins: number;
          premium_reward_coins: number;
        };
        Update: Partial<Database["public"]["Tables"]["battle_pass_tiers"]["Insert"]>;
        Relationships: [];
      };
      farm_battle_pass_claims: {
        Row: {
          user_id: string;
          tier: number;
          claimed_free: boolean;
          claimed_premium: boolean;
        };
        Insert: {
          user_id: string;
          tier: number;
          claimed_free?: boolean;
          claimed_premium?: boolean;
        };
        Update: Partial<Database["public"]["Tables"]["farm_battle_pass_claims"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_battle_pass_claims_tier_fkey";
            columns: ["tier"];
            isOneToOne: false;
            referencedRelation: "battle_pass_tiers";
            referencedColumns: ["tier"];
          },
        ];
      };
      market_offers: {
        Row: {
          id: number;
          offerer_id: string;
          give_item_kind: "crop" | "animal_product" | "crafted_product" | "feed" | "coins" | "water" | "fruit" | "crafted_fruit_product";
          give_item_id: string | null;
          give_quality: string | null;
          give_quantity: number;
          want_item_kind: "crop" | "animal_product" | "crafted_product" | "feed" | "coins" | "water" | "fruit" | "crafted_fruit_product";
          want_item_id: string | null;
          want_quality: string | null;
          want_quantity: number;
          status: "open" | "cancelled" | "fulfilled";
          created_at: string;
          fulfilled_by: string | null;
          fulfilled_at: string | null;
        };
        Insert: {
          id?: number;
          offerer_id: string;
          give_item_kind: "crop" | "animal_product" | "crafted_product" | "feed" | "coins" | "water" | "fruit" | "crafted_fruit_product";
          give_item_id?: string | null;
          give_quality?: string | null;
          give_quantity: number;
          want_item_kind: "crop" | "animal_product" | "crafted_product" | "feed" | "coins" | "water" | "fruit" | "crafted_fruit_product";
          want_item_id?: string | null;
          want_quality?: string | null;
          want_quantity: number;
          status?: "open" | "cancelled" | "fulfilled";
          created_at?: string;
          fulfilled_by?: string | null;
          fulfilled_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["market_offers"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "market_offers_offerer_id_fkey";
            columns: ["offerer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      pvp_tiers: {
        Row: {
          tier: number;
          name: string;
          emoji: string;
          min_rating: number;
        };
        Insert: {
          tier: number;
          name: string;
          emoji: string;
          min_rating: number;
        };
        Update: Partial<Database["public"]["Tables"]["pvp_tiers"]["Insert"]>;
        Relationships: [];
      };
      pvp_profiles: {
        Row: {
          user_id: string;
          pvp_rating: number;
          pvp_attack_energy: number;
          pvp_attack_energy_updated_at: string;
          pvp_shielded_until: string | null;
          pvp_insurance_active: boolean;
          pvp_map_x: number;
          pvp_map_y: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          pvp_rating?: number;
          pvp_attack_energy?: number;
          pvp_attack_energy_updated_at?: string;
          pvp_shielded_until?: string | null;
          pvp_insurance_active?: boolean;
          pvp_map_x?: number;
          pvp_map_y?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["pvp_profiles"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "pvp_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      pvp_upgrades: {
        Row: {
          id: string;
          category: "attack" | "defense";
          name: string;
          emoji: string;
          tier: number;
          cost_coins: number;
          bonus_type: "flat" | "percent";
          bonus_value: number;
          prerequisite_upgrade_id: string | null;
        };
        Insert: {
          id: string;
          category: "attack" | "defense";
          name: string;
          emoji: string;
          tier: number;
          cost_coins: number;
          bonus_type: "flat" | "percent";
          bonus_value: number;
          prerequisite_upgrade_id?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["pvp_upgrades"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "pvp_upgrades_prerequisite_upgrade_id_fkey";
            columns: ["prerequisite_upgrade_id"];
            isOneToOne: false;
            referencedRelation: "pvp_upgrades";
            referencedColumns: ["id"];
          },
        ];
      };
      farm_pvp_upgrades_owned: {
        Row: {
          user_id: string;
          upgrade_id: string;
          purchased_at: string;
        };
        Insert: {
          user_id: string;
          upgrade_id: string;
          purchased_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["farm_pvp_upgrades_owned"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "farm_pvp_upgrades_owned_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "farm_pvp_upgrades_owned_upgrade_id_fkey";
            columns: ["upgrade_id"];
            isOneToOne: false;
            referencedRelation: "pvp_upgrades";
            referencedColumns: ["id"];
          },
        ];
      };
      pvp_bots: {
        Row: {
          id: number;
          name: string;
          avatar_emoji: string;
          tier: number;
          rating: number;
          map_x: number;
          map_y: number;
          defense_power: number;
          loot_coins: number;
          rotation_day: string;
          shielded_until: string | null;
        };
        Insert: {
          id?: number;
          name: string;
          avatar_emoji: string;
          tier: number;
          rating: number;
          map_x: number;
          map_y: number;
          defense_power: number;
          loot_coins: number;
          rotation_day: string;
          shielded_until?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["pvp_bots"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "pvp_bots_tier_fkey";
            columns: ["tier"];
            isOneToOne: false;
            referencedRelation: "pvp_tiers";
            referencedColumns: ["tier"];
          },
        ];
      };
      pvp_bot_rotations: {
        Row: {
          rotation_day: string;
        };
        Insert: {
          rotation_day: string;
        };
        Update: Partial<Database["public"]["Tables"]["pvp_bot_rotations"]["Insert"]>;
        Relationships: [];
      };
      pvp_battle_log: {
        Row: {
          id: number;
          attacker_user_id: string;
          defender_user_id: string | null;
          defender_bot_id: number | null;
          attacker_won: boolean;
          rating_delta: number;
          coins_looted: number;
          tiles_raided: number;
          animal_killed: boolean;
          created_at: string;
        };
        Insert: {
          id?: number;
          attacker_user_id: string;
          defender_user_id?: string | null;
          defender_bot_id?: number | null;
          attacker_won: boolean;
          rating_delta: number;
          coins_looted?: number;
          tiles_raided?: number;
          animal_killed?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["pvp_battle_log"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "pvp_battle_log_attacker_user_id_fkey";
            columns: ["attacker_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pvp_battle_log_defender_user_id_fkey";
            columns: ["defender_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pvp_battle_log_defender_bot_id_fkey";
            columns: ["defender_bot_id"];
            isOneToOne: false;
            referencedRelation: "pvp_bots";
            referencedColumns: ["id"];
          },
        ];
      };
      server_error_log: {
        Row: {
          id: number;
          route: string;
          user_id: string | null;
          message: string;
          details: Record<string, unknown> | null;
          created_at: string;
        };
        Insert: {
          id?: number;
          route: string;
          user_id?: string | null;
          message: string;
          details?: Record<string, unknown> | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["server_error_log"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "server_error_log_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
    Functions: {
      grant_farm_ad_reward: {
        Args: { p_telegram_id: number; p_reward_type: string };
        Returns: { ok: boolean; reason: string }[];
      };
      grant_ad_reward: {
        Args: {
          p_telegram_id: number;
          p_reward_sats?: number;
          p_daily_limit?: number;
        };
        Returns: {
          ok: boolean;
          reason: string;
          balance_sats: number | null;
          views_today: number | null;
        }[];
      };
      clear_tile: {
        Args: { p_user_id: string; p_tile_index: number };
        Returns: { ok: boolean; reason: string }[];
      };
      plant_tile: {
        Args: { p_user_id: string; p_tile_index: number; p_crop_id: string };
        Returns: { ok: boolean; reason: string }[];
      };
      water_tile: {
        Args: { p_user_id: string; p_tile_index: number };
        Returns: { ok: boolean; reason: string }[];
      };
      cancel_tile: {
        Args: { p_user_id: string; p_tile_index: number };
        Returns: { ok: boolean; reason: string; refund_coins: number | null }[];
      };
      harvest_tile: {
        Args: { p_user_id: string; p_tile_index: number };
        Returns: {
          ok: boolean;
          reason: string;
          quality: string | null;
          coins: number | null;
          xp: number | null;
          level: number | null;
        }[];
      };
      buy_tree: {
        Args: { p_user_id: string; p_slot_index: number; p_tree_type_id: string };
        Returns: { ok: boolean; reason: string }[];
      };
      collect_tree: {
        Args: { p_user_id: string; p_tree_id: number };
        Returns: { ok: boolean; reason: string; xp: number | null; level: number | null }[];
      };
      chop_tree: {
        Args: { p_user_id: string; p_tree_id: number };
        Returns: { ok: boolean; reason: string; removal_ready_at: string | null }[];
      };
      get_farm_orchard_trees: {
        Args: { p_user_id: string };
        Returns: {
          id: number;
          slot_index: number;
          tree_type_id: string;
          planted_at: string;
          ready_at: string;
          removal_started_at: string | null;
        }[];
      };
      sell_fruit: {
        Args: { p_user_id: string; p_tree_type_id: string; p_quantity: number };
        Returns: { ok: boolean; reason: string; coins: number | null }[];
      };
      start_fruit_craft: {
        Args: { p_user_id: string; p_tree_type_id: string };
        Returns: { ok: boolean; reason: string }[];
      };
      collect_fruit_craft: {
        Args: { p_user_id: string; p_tree_type_id: string };
        Returns: { ok: boolean; reason: string; xp: number | null; level: number | null }[];
      };
      sell_crafted_fruit_product: {
        Args: { p_user_id: string; p_tree_type_id: string; p_quantity: number };
        Returns: { ok: boolean; reason: string; coins: number | null }[];
      };
      buy_theme: {
        Args: { p_user_id: string; p_theme_id: string };
        Returns: { ok: boolean; reason: string }[];
      };
      set_farm_theme: {
        Args: { p_user_id: string; p_theme_id: string };
        Returns: { ok: boolean; reason: string }[];
      };
      buy_vehicle: {
        Args: { p_user_id: string; p_vehicle_id: string };
        Returns: { ok: boolean; reason: string }[];
      };
      get_current_export_order: {
        Args: Record<string, never>;
        Returns: {
          id: number | null;
          country_name: string | null;
          crop_id: string | null;
          target_quantity: number | null;
          total_contributed: number | null;
          status: string | null;
          opened_at: string | null;
          closes_at: string | null;
        }[];
      };
      contribute_to_export_order: {
        Args: { p_user_id: string; p_quality: string; p_quantity: number };
        Returns: {
          ok: boolean;
          reason: string;
          rewarded_coins: number | null;
          rewarded_xp: number | null;
          level: number | null;
        }[];
      };
      get_top_suppliers_today: {
        Args: Record<string, never>;
        Returns: { user_id: string; quantity: number }[];
      };
      close_export_daily_leaderboard_if_due: {
        Args: Record<string, never>;
        Returns: void;
      };
      harvest_all_tiles: {
        Args: { p_user_id: string };
        Returns: {
          ok: boolean;
          reason: string;
          harvested_count: number | null;
          xp: number | null;
          level: number | null;
        }[];
      };
      plant_all_tiles: {
        Args: { p_user_id: string; p_crop_id: string; p_max_quantity?: number | null };
        Returns: { ok: boolean; reason: string; planted_count: number | null; watered_count: number | null }[];
      };
      water_all_tiles: {
        Args: { p_user_id: string };
        Returns: { ok: boolean; reason: string; watered_count: number | null }[];
      };
      sell_crops: {
        Args: { p_user_id: string; p_crop_id: string; p_quality: string; p_quantity: number };
        Returns: { ok: boolean; reason: string; coins: number | null }[];
      };
      expand_grid: {
        Args: { p_user_id: string };
        Returns: { ok: boolean; reason: string; grid_size: number | null }[];
      };
      collect_well_water: {
        Args: { p_user_id: string };
        Returns: { ok: boolean; reason: string; water_amount: number | null }[];
      };
      buy_water: {
        Args: { p_user_id: string; p_quantity: number };
        Returns: { ok: boolean; reason: string; water_amount: number | null }[];
      };
      upgrade_well: {
        Args: { p_user_id: string };
        Returns: { ok: boolean; reason: string; well_level: number | null }[];
      };
      upgrade_well_storage: {
        Args: { p_user_id: string };
        Returns: { ok: boolean; reason: string; well_storage_level: number | null; water_capacity: number | null }[];
      };
      buy_animal: {
        Args: { p_user_id: string; p_slot_index: number; p_animal_type_id: string };
        Returns: { ok: boolean; reason: string }[];
      };
      feed_animal: {
        Args: { p_user_id: string; p_animal_id: number; p_use_premium?: boolean };
        Returns: { ok: boolean; reason: string }[];
      };
      collect_animal: {
        Args: { p_user_id: string; p_animal_id: number; p_keep?: boolean };
        Returns: { ok: boolean; reason: string; coins: number | null; xp: number | null; level: number | null }[];
      };
      sell_animal: {
        Args: { p_user_id: string; p_animal_id: number };
        Returns: { ok: boolean; reason: string; coins: number | null }[];
      };
      craft_feed: {
        Args: { p_user_id: string; p_feed_type_id: string; p_quantity: number };
        Returns: { ok: boolean; reason: string }[];
      };
      start_product_craft: {
        Args: { p_user_id: string; p_animal_type_id: string };
        Returns: { ok: boolean; reason: string }[];
      };
      collect_product_craft: {
        Args: { p_user_id: string; p_animal_type_id: string };
        Returns: { ok: boolean; reason: string; xp: number | null; level: number | null }[];
      };
      sell_crafted_product: {
        Args: { p_user_id: string; p_animal_type_id: string; p_quantity: number };
        Returns: { ok: boolean; reason: string; coins: number | null }[];
      };
      redeem_stars_purchase: {
        Args: { p_user_id: string; p_action: string; p_payload: Record<string, unknown> };
        Returns: { ok: boolean; reason: string }[];
      };
      claim_daily_challenge: {
        Args: { p_user_id: string; p_challenge_id: string; p_multiplier?: number };
        Returns: { ok: boolean; reason: string; coins: number | null; xp: number | null; level: number | null }[];
      };
      claim_milestone: {
        Args: { p_user_id: string; p_milestone_id: string; p_multiplier?: number };
        Returns: { ok: boolean; reason: string; coins: number | null }[];
      };
      claim_battle_pass_tier: {
        Args: { p_user_id: string; p_tier: number };
        Returns: { ok: boolean; reason: string; coins: number | null }[];
      };
      is_battle_pass_active: {
        Args: { p_user_id: string };
        Returns: boolean;
      };
      create_market_offer: {
        Args: {
          p_user_id: string;
          p_give_item_kind: string;
          p_give_item_id: string | null;
          p_give_quality: string | null;
          p_give_quantity: number;
          p_want_item_kind: string;
          p_want_item_id: string | null;
          p_want_quality: string | null;
          p_want_quantity: number;
        };
        Returns: { ok: boolean; reason: string; offer_id: number | null }[];
      };
      cancel_market_offer: {
        Args: { p_user_id: string; p_offer_id: number };
        Returns: { ok: boolean; reason: string }[];
      };
      accept_market_offer: {
        Args: { p_user_id: string; p_offer_id: number };
        Returns: { ok: boolean; reason: string }[];
      };
      pvp_tier_for_rating: {
        Args: { p_rating: number };
        Returns: number;
      };
      accrue_pvp_attack_energy: {
        Args: { p_user_id: string };
        Returns: Database["public"]["Tables"]["pvp_profiles"]["Row"];
      };
      buy_pvp_upgrade: {
        Args: { p_user_id: string; p_upgrade_id: string };
        Returns: { ok: boolean; reason: string; coins: number | null }[];
      };
      refresh_pvp_bots_if_due: {
        Args: Record<string, never>;
        Returns: void;
      };
      attack_pvp_target: {
        Args: { p_attacker_user_id: string; p_defender_user_id?: string | null; p_defender_bot_id?: number | null };
        Returns: {
          ok: boolean;
          reason: string;
          attacker_won: boolean | null;
          rating_delta: number | null;
          new_rating: number | null;
          coins_looted: number | null;
          xp_gained: number | null;
          new_level: number | null;
          tiles_raided: number | null;
          animal_killed: boolean | null;
          attacker_energy: number | null;
        }[];
      };
    };
  };
}
