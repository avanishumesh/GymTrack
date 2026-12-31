export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      allowed_emails: {
        Row: {
          created_at: string;
          email: string;
        };
        Insert: {
          created_at?: string;
          email: string;
        };
        Update: {
          created_at?: string;
          email?: string;
        };
        Relationships: [];
      };
      exercises: {
        Row: {
          archived: boolean;
          created_at: string;
          id: string;
          muscle_group: string;
          name: string;
          user_id: string;
        };
        Insert: {
          archived?: boolean;
          created_at?: string;
          id?: string;
          muscle_group: string;
          name: string;
          user_id?: string;
        };
        Update: {
          archived?: boolean;
          created_at?: string;
          id?: string;
          muscle_group?: string;
          name?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      sets: {
        Row: {
          exercise_id: string;
          id: string;
          logged_at: string;
          reps: number;
          user_id: string;
          weight: number;
        };
        Insert: {
          exercise_id: string;
          id?: string;
          logged_at?: string;
          reps: number;
          user_id?: string;
          weight: number;
        };
        Update: {
          exercise_id?: string;
          id?: string;
          logged_at?: string;
          reps?: number;
          user_id?: string;
          weight?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
