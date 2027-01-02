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
      ai_tutor_conversations: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          level: string | null;
          subject: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          level?: string | null;
          subject?: string | null;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          level?: string | null;
          subject?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ai_tutor_conversations_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ai_tutor_messages: {
        Row: {
          content: string;
          conversation_id: string;
          created_at: string;
          id: string;
          images: Json;
          metadata: Json;
          role: string;
        };
        Insert: {
          content?: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          images?: Json;
          metadata?: Json;
          role: string;
        };
        Update: {
          content?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          images?: Json;
          metadata?: Json;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ai_tutor_messages_conversation_id_fkey';
            columns: ['conversation_id'];
            isOneToOne: false;
            referencedRelation: 'ai_tutor_conversations';
            referencedColumns: ['id'];
          },
        ];
      };
      family_link_approvals: {
        Row: {
          approved_at: string;
          approved_by: string;
          parent_id: string;
          reason: string;
          student_id: string;
        };
        Insert: {
          approved_at?: string;
          approved_by: string;
          parent_id: string;
          reason: string;
          student_id: string;
        };
        Update: {
          approved_at?: string;
          approved_by?: string;
          parent_id?: string;
          reason?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'family_link_approvals_approved_by_fkey';
            columns: ['approved_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'family_link_approvals_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'family_link_approvals_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      faqs: {
        Row: {
          answer: string;
          created_at: string | null;
          id: string;
          is_active: boolean | null;
          question: string;
          updated_at: string | null;
        };
        Insert: {
          answer: string;
          created_at?: string | null;
          id?: string;
          is_active?: boolean | null;
          question: string;
          updated_at?: string | null;
        };
        Update: {
          answer?: string;
          created_at?: string | null;
          id?: string;
          is_active?: boolean | null;
          question?: string;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      message_thread_participants: {
        Row: {
          joined_at: string;
          role: string | null;
          thread_id: string;
          user_id: string;
        };
        Insert: {
          joined_at?: string;
          role?: string | null;
          thread_id: string;
          user_id: string;
        };
        Update: {
          joined_at?: string;
          role?: string | null;
          thread_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'message_thread_participants_thread_id_fkey';
            columns: ['thread_id'];
            isOneToOne: false;
            referencedRelation: 'message_threads';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'message_thread_participants_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      message_threads: {
        Row: {
          created_at: string | null;
          created_by: string | null;
          id: string;
          is_active: boolean | null;
          subject: string;
          updated_at: string | null;
        };
        Insert: {
          created_at?: string | null;
          created_by?: string | null;
          id?: string;
          is_active?: boolean | null;
          subject: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          created_by?: string | null;
          id?: string;
          is_active?: boolean | null;
          subject?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'message_threads_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      messages: {
        Row: {
          content: string;
          created_at: string | null;
          id: string;
          is_read: boolean | null;
          sender_id: string | null;
          thread_id: string | null;
        };
        Insert: {
          content: string;
          created_at?: string | null;
          id?: string;
          is_read?: boolean | null;
          sender_id?: string | null;
          thread_id?: string | null;
        };
        Update: {
          content?: string;
          created_at?: string | null;
          id?: string;
          is_read?: boolean | null;
          sender_id?: string | null;
          thread_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_thread_id_fkey';
            columns: ['thread_id'];
            isOneToOne: false;
            referencedRelation: 'message_threads';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string | null;
          data: Json | null;
          id: string;
          is_read: boolean | null;
          message: string;
          title: string;
          type: Database['public']['Enums']['notification_type'];
          user_id: string | null;
        };
        Insert: {
          created_at?: string | null;
          data?: Json | null;
          id?: string;
          is_read?: boolean | null;
          message: string;
          title: string;
          type: Database['public']['Enums']['notification_type'];
          user_id?: string | null;
        };
        Update: {
          created_at?: string | null;
          data?: Json | null;
          id?: string;
          is_read?: boolean | null;
          message?: string;
          title?: string;
          type?: Database['public']['Enums']['notification_type'];
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      payments: {
        Row: {
          amount_cents: number;
          created_at: string | null;
          currency: string | null;
          hosted_invoice_url: string | null;
          id: string;
          invoice_pdf_url: string | null;
          kind: string;
          level: string | null;
          metadata: Json | null;
          paid_at: string | null;
          plan_id: string;
          receipt_url: string | null;
          refunded_amount_cents: number;
          refunded_sessions: number;
          sessions_count: number | null;
          status: string;
          stripe_checkout_session: string | null;
          stripe_customer_id: string | null;
          stripe_invoice_id: string | null;
          stripe_payment_intent: string | null;
          stripe_subscription_id: string | null;
          student_id: string;
          updated_at: string | null;
        };
        Insert: {
          amount_cents: number;
          created_at?: string | null;
          currency?: string | null;
          hosted_invoice_url?: string | null;
          id?: string;
          invoice_pdf_url?: string | null;
          kind: string;
          level?: string | null;
          metadata?: Json | null;
          paid_at?: string | null;
          plan_id: string;
          receipt_url?: string | null;
          refunded_amount_cents?: number;
          refunded_sessions?: number;
          sessions_count?: number | null;
          status?: string;
          stripe_checkout_session?: string | null;
          stripe_customer_id?: string | null;
          stripe_invoice_id?: string | null;
          stripe_payment_intent?: string | null;
          stripe_subscription_id?: string | null;
          student_id: string;
          updated_at?: string | null;
        };
        Update: {
          amount_cents?: number;
          created_at?: string | null;
          currency?: string | null;
          hosted_invoice_url?: string | null;
          id?: string;
          invoice_pdf_url?: string | null;
          kind?: string;
          level?: string | null;
          metadata?: Json | null;
          paid_at?: string | null;
          plan_id?: string;
          receipt_url?: string | null;
          refunded_amount_cents?: number;
          refunded_sessions?: number;
          sessions_count?: number | null;
          status?: string;
          stripe_checkout_session?: string | null;
          stripe_customer_id?: string | null;
          stripe_invoice_id?: string | null;
          stripe_payment_intent?: string | null;
          stripe_subscription_id?: string | null;
          student_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'payments_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          address: string | null;
          avatar_url: string | null;
          city: string | null;
          country: string | null;
          created_at: string | null;
          date_of_birth: string | null;
          email: string;
          email_verified: boolean | null;
          first_name: string;
          id: string;
          is_active: boolean | null;
          language: string | null;
          last_name: string;
          phone: string | null;
          postal_code: string | null;
          role: Database['public']['Enums']['user_role'];
          session_version: number;
          stripe_customer_id: string | null;
          timezone: string | null;
          updated_at: string | null;
        };
        Insert: {
          address?: string | null;
          avatar_url?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string | null;
          date_of_birth?: string | null;
          email: string;
          email_verified?: boolean | null;
          first_name: string;
          id?: string;
          is_active?: boolean | null;
          language?: string | null;
          last_name: string;
          phone?: string | null;
          postal_code?: string | null;
          role?: Database['public']['Enums']['user_role'];
          session_version?: number;
          stripe_customer_id?: string | null;
          timezone?: string | null;
          updated_at?: string | null;
        };
        Update: {
          address?: string | null;
          avatar_url?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string | null;
          date_of_birth?: string | null;
          email?: string;
          email_verified?: boolean | null;
          first_name?: string;
          id?: string;
          is_active?: boolean | null;
          language?: string | null;
          last_name?: string;
          phone?: string | null;
          postal_code?: string | null;
          role?: Database['public']['Enums']['user_role'];
          session_version?: number;
          stripe_customer_id?: string | null;
          timezone?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      reviews: {
        Row: {
          avatar_url: string | null;
          content: string;
          created_at: string | null;
          id: string;
          is_approved: boolean | null;
          rating: number | null;
          student_id: string | null;
          student_name: string;
          student_role: string | null;
          tutor_id: string | null;
          updated_at: string | null;
        };
        Insert: {
          avatar_url?: string | null;
          content: string;
          created_at?: string | null;
          id?: string;
          is_approved?: boolean | null;
          rating?: number | null;
          student_id?: string | null;
          student_name: string;
          student_role?: string | null;
          tutor_id?: string | null;
          updated_at?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          content?: string;
          created_at?: string | null;
          id?: string;
          is_approved?: boolean | null;
          rating?: number | null;
          student_id?: string | null;
          student_name?: string;
          student_role?: string | null;
          tutor_id?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'reviews_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reviews_tutor_id_fkey';
            columns: ['tutor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      session_assessments: {
        Row: {
          collaboration: number;
          comprehension: number;
          concentration: number;
          created_at: string | null;
          id: string;
          improvement: number;
          notes: string | null;
          participation: number;
          preparation: number;
          retention: number;
          session_id: string | null;
          student_id: string | null;
          time_management: number;
          tutor_id: string | null;
          updated_at: string | null;
        };
        Insert: {
          collaboration: number;
          comprehension: number;
          concentration: number;
          created_at?: string | null;
          id?: string;
          improvement: number;
          notes?: string | null;
          participation: number;
          preparation: number;
          retention: number;
          session_id?: string | null;
          student_id?: string | null;
          time_management: number;
          tutor_id?: string | null;
          updated_at?: string | null;
        };
        Update: {
          collaboration?: number;
          comprehension?: number;
          concentration?: number;
          created_at?: string | null;
          id?: string;
          improvement?: number;
          notes?: string | null;
          participation?: number;
          preparation?: number;
          retention?: number;
          session_id?: string | null;
          student_id?: string | null;
          time_management?: number;
          tutor_id?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'session_assessments_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: true;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_assessments_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_assessments_tutor_id_fkey';
            columns: ['tutor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      session_participants: {
        Row: {
          added_at: string | null;
          id: string;
          session_id: string;
          student_id: string;
        };
        Insert: {
          added_at?: string | null;
          id?: string;
          session_id: string;
          student_id: string;
        };
        Update: {
          added_at?: string | null;
          id?: string;
          session_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'session_participants_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_participants_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      session_payments: {
        Row: {
          amount_cents: number;
          created_at: string | null;
          id: string;
          paid_at: string | null;
          platform_commission_cents: number;
          session_id: string | null;
          status: string;
          student_id: string | null;
          tutor_commission_cents: number;
          tutor_id: string | null;
          updated_at: string | null;
        };
        Insert: {
          amount_cents: number;
          created_at?: string | null;
          id?: string;
          paid_at?: string | null;
          platform_commission_cents: number;
          session_id?: string | null;
          status: string;
          student_id?: string | null;
          tutor_commission_cents: number;
          tutor_id?: string | null;
          updated_at?: string | null;
        };
        Update: {
          amount_cents?: number;
          created_at?: string | null;
          id?: string;
          paid_at?: string | null;
          platform_commission_cents?: number;
          session_id?: string | null;
          status?: string;
          student_id?: string | null;
          tutor_commission_cents?: number;
          tutor_id?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'session_payments_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_payments_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_payments_tutor_id_fkey';
            columns: ['tutor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      sessions: {
        Row: {
          completed_at: string | null;
          created_at: string | null;
          duration_minutes: number | null;
          ended_at: string | null;
          homework_assigned: string | null;
          id: string;
          level: string;
          session_type: string;
          started_at: string | null;
          status: string;
          student_id: string | null;
          student_notes: string | null;
          student_rating: number | null;
          subject: string;
          topics_covered: string | null;
          tutor_id: string | null;
          tutor_notes: string | null;
          tutor_rating: number | null;
          updated_at: string | null;
        };
        Insert: {
          completed_at?: string | null;
          created_at?: string | null;
          duration_minutes?: number | null;
          ended_at?: string | null;
          homework_assigned?: string | null;
          id?: string;
          level: string;
          session_type: string;
          started_at?: string | null;
          status: string;
          student_id?: string | null;
          student_notes?: string | null;
          student_rating?: number | null;
          subject: string;
          topics_covered?: string | null;
          tutor_id?: string | null;
          tutor_notes?: string | null;
          tutor_rating?: number | null;
          updated_at?: string | null;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string | null;
          duration_minutes?: number | null;
          ended_at?: string | null;
          homework_assigned?: string | null;
          id?: string;
          level?: string;
          session_type?: string;
          started_at?: string | null;
          status?: string;
          student_id?: string | null;
          student_notes?: string | null;
          student_rating?: number | null;
          subject?: string;
          topics_covered?: string | null;
          tutor_id?: string | null;
          tutor_notes?: string | null;
          tutor_rating?: number | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sessions_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sessions_tutor_id_fkey';
            columns: ['tutor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      student_credit_ledger: {
        Row: {
          created_at: string | null;
          delta: number;
          id: string;
          level: string;
          payment_id: string | null;
          reason: string;
          session_id: string | null;
          stripe_event_id: string | null;
          stripe_source_ref: string | null;
          student_id: string;
        };
        Insert: {
          created_at?: string | null;
          delta: number;
          id?: string;
          level: string;
          payment_id?: string | null;
          reason: string;
          session_id?: string | null;
          stripe_event_id?: string | null;
          stripe_source_ref?: string | null;
          student_id: string;
        };
        Update: {
          created_at?: string | null;
          delta?: number;
          id?: string;
          level?: string;
          payment_id?: string | null;
          reason?: string;
          session_id?: string | null;
          stripe_event_id?: string | null;
          stripe_source_ref?: string | null;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'student_credit_ledger_payment_id_fkey';
            columns: ['payment_id'];
            isOneToOne: false;
            referencedRelation: 'payments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'student_credit_ledger_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'student_credit_ledger_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      student_credits: {
        Row: {
          created_at: string | null;
          id: string;
          level: string;
          remaining_sessions: number;
          student_id: string;
          total_consumed: number;
          total_purchased: number;
          total_refunded: number;
          updated_at: string | null;
        };
        Insert: {
          created_at?: string | null;
          id?: string;
          level: string;
          remaining_sessions?: number;
          student_id: string;
          total_consumed?: number;
          total_purchased?: number;
          total_refunded?: number;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          level?: string;
          remaining_sessions?: number;
          student_id?: string;
          total_consumed?: number;
          total_purchased?: number;
          total_refunded?: number;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'student_credits_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      students: {
        Row: {
          academic_goals: string | null;
          address: string | null;
          city: string | null;
          country: string | null;
          created_at: string | null;
          date_of_birth: string | null;
          email: string | null;
          email_verified: boolean | null;
          emergency_contact: string | null;
          first_name: string | null;
          grade_level: string | null;
          id: string;
          is_active: boolean | null;
          language: string | null;
          last_name: string | null;
          learning_style: string | null;
          mfa_enabled: boolean | null;
          notify_email: boolean | null;
          notify_push: boolean | null;
          notify_sms: boolean | null;
          parent_email: string | null;
          parent_phone: string | null;
          parents_linked: string | null;
          phone: string | null;
          postal_code: string | null;
          school_name: string | null;
          theme: string | null;
          timezone: string | null;
          updated_at: string | null;
          user_id: string | null;
        };
        Insert: {
          academic_goals?: string | null;
          address?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string | null;
          date_of_birth?: string | null;
          email?: string | null;
          email_verified?: boolean | null;
          emergency_contact?: string | null;
          first_name?: string | null;
          grade_level?: string | null;
          id?: string;
          is_active?: boolean | null;
          language?: string | null;
          last_name?: string | null;
          learning_style?: string | null;
          mfa_enabled?: boolean | null;
          notify_email?: boolean | null;
          notify_push?: boolean | null;
          notify_sms?: boolean | null;
          parent_email?: string | null;
          parent_phone?: string | null;
          parents_linked?: string | null;
          phone?: string | null;
          postal_code?: string | null;
          school_name?: string | null;
          theme?: string | null;
          timezone?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          academic_goals?: string | null;
          address?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string | null;
          date_of_birth?: string | null;
          email?: string | null;
          email_verified?: boolean | null;
          emergency_contact?: string | null;
          first_name?: string | null;
          grade_level?: string | null;
          id?: string;
          is_active?: boolean | null;
          language?: string | null;
          last_name?: string | null;
          learning_style?: string | null;
          mfa_enabled?: boolean | null;
          notify_email?: boolean | null;
          notify_push?: boolean | null;
          notify_sms?: boolean | null;
          parent_email?: string | null;
          parent_phone?: string | null;
          parents_linked?: string | null;
          phone?: string | null;
          postal_code?: string | null;
          school_name?: string | null;
          theme?: string | null;
          timezone?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'students_parents_linked_fkey';
            columns: ['parents_linked'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'students_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      subscriptions: {
        Row: {
          cancel_at: string | null;
          cancel_at_period_end: boolean | null;
          canceled_at: string | null;
          created_at: string | null;
          current_period_end: string | null;
          current_period_start: string | null;
          id: string;
          level: string | null;
          plan_id: string;
          status: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string;
          student_id: string;
          updated_at: string | null;
        };
        Insert: {
          cancel_at?: string | null;
          cancel_at_period_end?: boolean | null;
          canceled_at?: string | null;
          created_at?: string | null;
          current_period_end?: string | null;
          current_period_start?: string | null;
          id?: string;
          level?: string | null;
          plan_id: string;
          status: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id: string;
          student_id: string;
          updated_at?: string | null;
        };
        Update: {
          cancel_at?: string | null;
          cancel_at_period_end?: boolean | null;
          canceled_at?: string | null;
          created_at?: string | null;
          current_period_end?: string | null;
          current_period_start?: string | null;
          id?: string;
          level?: string | null;
          plan_id?: string;
          status?: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string;
          student_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      tutor_student_assignments: {
        Row: {
          assigned_at: string | null;
          assigned_by: string | null;
          created_at: string | null;
          id: string;
          is_active: boolean | null;
          notes: string | null;
          student_id: string;
          tutor_id: string;
          updated_at: string | null;
        };
        Insert: {
          assigned_at?: string | null;
          assigned_by?: string | null;
          created_at?: string | null;
          id?: string;
          is_active?: boolean | null;
          notes?: string | null;
          student_id: string;
          tutor_id: string;
          updated_at?: string | null;
        };
        Update: {
          assigned_at?: string | null;
          assigned_by?: string | null;
          created_at?: string | null;
          id?: string;
          is_active?: boolean | null;
          notes?: string | null;
          student_id?: string;
          tutor_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'tutor_student_assignments_assigned_by_fkey';
            columns: ['assigned_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tutor_student_assignments_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tutor_student_assignments_tutor_id_fkey';
            columns: ['tutor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      tutors: {
        Row: {
          bio: string | null;
          created_at: string | null;
          experience_years: number | null;
          hourly_rate_cents: number | null;
          id: string;
          is_available: boolean | null;
          rating: number | null;
          subjects: string[] | null;
          total_reviews: number | null;
          updated_at: string | null;
          user_id: string | null;
        };
        Insert: {
          bio?: string | null;
          created_at?: string | null;
          experience_years?: number | null;
          hourly_rate_cents?: number | null;
          id?: string;
          is_available?: boolean | null;
          rating?: number | null;
          subjects?: string[] | null;
          total_reviews?: number | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          bio?: string | null;
          created_at?: string | null;
          experience_years?: number | null;
          hourly_rate_cents?: number | null;
          id?: string;
          is_available?: boolean | null;
          rating?: number | null;
          subjects?: string[] | null;
          total_reviews?: number | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'tutors_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_security_challenges: {
        Row: {
          created_at: string | null;
          credential_type: string;
          credential_value: string | null;
          expires_at: string | null;
          id: string;
          is_active: boolean | null;
          last_used_at: string | null;
          updated_at: string | null;
          user_id: string | null;
        };
        Insert: {
          created_at?: string | null;
          credential_type: string;
          credential_value?: string | null;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean | null;
          last_used_at?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string | null;
          credential_type?: string;
          credential_value?: string | null;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean | null;
          last_used_at?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'user_security_challenges_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_settings: {
        Row: {
          created_at: string;
          notifications: Json;
          preferences: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          notifications?: Json;
          preferences?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          notifications?: Json;
          preferences?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_settings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      apply_stripe_payment: {
        Args: { p_event_id: string; p_payment: Json };
        Returns: {
          applied: boolean;
          payment_id: string;
        }[];
      };
      apply_stripe_refund: {
        Args: {
          p_event_id: string;
          p_manual_approval?: boolean;
          p_payment_id: string;
          p_refund: Json;
        };
        Returns: {
          applied: boolean;
          payment_id: string;
          revoked_sessions: number;
        }[];
      };
      approve_family_link: {
        Args: {
          p_actor_id: string;
          p_parent_id: string;
          p_reason: string;
          p_student_id: string;
        };
        Returns: undefined;
      };
      assign_tutor_to_student: {
        Args: {
          p_assigned_by?: string;
          p_notes?: string;
          p_student_id: string;
          p_tutor_id: string;
        };
        Returns: string;
      };
      create_authorized_message_thread: {
        Args: {
          p_actor_id: string;
          p_content: string;
          p_member_id: string;
          p_recipients: string[];
          p_subject: string;
        };
        Returns: Json;
      };
      deassign_tutor_from_student: {
        Args: { p_student_id: string; p_tutor_id: string };
        Returns: boolean;
      };
      get_student_assigned_tutors: {
        Args: { p_student_id: string };
        Returns: {
          assigned_at: string;
          bio: string;
          experience_years: number;
          is_available: boolean;
          notes: string;
          subjects: string[];
          tutor_avatar: string;
          tutor_email: string;
          tutor_id: string;
          tutor_name: string;
        }[];
      };
      issue_sms_mfa_challenge: {
        Args: {
          p_credential_type: string;
          p_expires_at: string;
          p_max_sends: number;
          p_payload: Record<string, unknown>;
          p_user_id: string;
          p_window_ms: number;
        };
        Returns: boolean;
      };
      record_stripe_failed_invoice: {
        Args: { p_event_id: string; p_payment: Json };
        Returns: {
          applied: boolean;
          payment_id: string;
        }[];
      };
      revoke_user_sessions: {
        Args: { p_user_id: string };
        Returns: number;
      };
      verify_and_consume_sms_mfa: {
        Args: {
          p_code_hash: string;
          p_credential_type: string;
          p_max_attempts: number;
          p_phone: string | null;
          p_ticket: string | null;
          p_user_id: string;
        };
        Returns: string;
      };
    };
    Enums: {
      notification_type:
        | 'ASSIGNMENT'
        | 'MESSAGE'
        | 'BOOKING'
        | 'PAYMENT'
        | 'SYSTEM'
        | 'PROFILE'
        | 'PASSWORD'
        | 'SESSION_UPDATE'
        | 'TUTOR_ASSIGNMENT';
      user_role: 'ADMIN' | 'TUTOR' | 'STUDENT' | 'PARENT';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  storage: {
    Tables: {
      buckets: {
        Row: {
          allowed_mime_types: string[] | null;
          avif_autodetection: boolean | null;
          created_at: string | null;
          file_size_limit: number | null;
          id: string;
          name: string;
          owner: string | null;
          owner_id: string | null;
          public: boolean | null;
          type: Database['storage']['Enums']['buckettype'];
          updated_at: string | null;
        };
        Insert: {
          allowed_mime_types?: string[] | null;
          avif_autodetection?: boolean | null;
          created_at?: string | null;
          file_size_limit?: number | null;
          id: string;
          name: string;
          owner?: string | null;
          owner_id?: string | null;
          public?: boolean | null;
          type?: Database['storage']['Enums']['buckettype'];
          updated_at?: string | null;
        };
        Update: {
          allowed_mime_types?: string[] | null;
          avif_autodetection?: boolean | null;
          created_at?: string | null;
          file_size_limit?: number | null;
          id?: string;
          name?: string;
          owner?: string | null;
          owner_id?: string | null;
          public?: boolean | null;
          type?: Database['storage']['Enums']['buckettype'];
          updated_at?: string | null;
        };
        Relationships: [];
      };
      buckets_analytics: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          format: string;
          id: string;
          name: string;
          type: Database['storage']['Enums']['buckettype'];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          format?: string;
          id?: string;
          name: string;
          type?: Database['storage']['Enums']['buckettype'];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          format?: string;
          id?: string;
          name?: string;
          type?: Database['storage']['Enums']['buckettype'];
          updated_at?: string;
        };
        Relationships: [];
      };
      buckets_vectors: {
        Row: {
          created_at: string;
          id: string;
          type: Database['storage']['Enums']['buckettype'];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id: string;
          type?: Database['storage']['Enums']['buckettype'];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          type?: Database['storage']['Enums']['buckettype'];
          updated_at?: string;
        };
        Relationships: [];
      };
      iceberg_namespaces: {
        Row: {
          bucket_name: string;
          catalog_id: string;
          created_at: string;
          id: string;
          metadata: Json;
          name: string;
          updated_at: string;
        };
        Insert: {
          bucket_name: string;
          catalog_id: string;
          created_at?: string;
          id?: string;
          metadata?: Json;
          name: string;
          updated_at?: string;
        };
        Update: {
          bucket_name?: string;
          catalog_id?: string;
          created_at?: string;
          id?: string;
          metadata?: Json;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'iceberg_namespaces_catalog_id_fkey';
            columns: ['catalog_id'];
            isOneToOne: false;
            referencedRelation: 'buckets_analytics';
            referencedColumns: ['id'];
          },
        ];
      };
      iceberg_tables: {
        Row: {
          bucket_name: string;
          catalog_id: string;
          created_at: string;
          id: string;
          location: string;
          name: string;
          namespace_id: string;
          remote_table_id: string | null;
          shard_id: string | null;
          shard_key: string | null;
          updated_at: string;
        };
        Insert: {
          bucket_name: string;
          catalog_id: string;
          created_at?: string;
          id?: string;
          location: string;
          name: string;
          namespace_id: string;
          remote_table_id?: string | null;
          shard_id?: string | null;
          shard_key?: string | null;
          updated_at?: string;
        };
        Update: {
          bucket_name?: string;
          catalog_id?: string;
          created_at?: string;
          id?: string;
          location?: string;
          name?: string;
          namespace_id?: string;
          remote_table_id?: string | null;
          shard_id?: string | null;
          shard_key?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'iceberg_tables_catalog_id_fkey';
            columns: ['catalog_id'];
            isOneToOne: false;
            referencedRelation: 'buckets_analytics';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'iceberg_tables_namespace_id_fkey';
            columns: ['namespace_id'];
            isOneToOne: false;
            referencedRelation: 'iceberg_namespaces';
            referencedColumns: ['id'];
          },
        ];
      };
      migrations: {
        Row: {
          executed_at: string | null;
          hash: string;
          id: number;
          name: string;
        };
        Insert: {
          executed_at?: string | null;
          hash: string;
          id: number;
          name: string;
        };
        Update: {
          executed_at?: string | null;
          hash?: string;
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
      objects: {
        Row: {
          bucket_id: string | null;
          created_at: string | null;
          id: string;
          last_accessed_at: string | null;
          metadata: Json | null;
          name: string | null;
          owner: string | null;
          owner_id: string | null;
          path_tokens: string[] | null;
          updated_at: string | null;
          user_metadata: Json | null;
          version: string | null;
        };
        Insert: {
          bucket_id?: string | null;
          created_at?: string | null;
          id?: string;
          last_accessed_at?: string | null;
          metadata?: Json | null;
          name?: string | null;
          owner?: string | null;
          owner_id?: string | null;
          path_tokens?: string[] | null;
          updated_at?: string | null;
          user_metadata?: Json | null;
          version?: string | null;
        };
        Update: {
          bucket_id?: string | null;
          created_at?: string | null;
          id?: string;
          last_accessed_at?: string | null;
          metadata?: Json | null;
          name?: string | null;
          owner?: string | null;
          owner_id?: string | null;
          path_tokens?: string[] | null;
          updated_at?: string | null;
          user_metadata?: Json | null;
          version?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'objects_bucketId_fkey';
            columns: ['bucket_id'];
            isOneToOne: false;
            referencedRelation: 'buckets';
            referencedColumns: ['id'];
          },
        ];
      };
      s3_multipart_uploads: {
        Row: {
          bucket_id: string;
          created_at: string;
          id: string;
          in_progress_size: number;
          key: string;
          metadata: Json | null;
          owner_id: string | null;
          upload_signature: string;
          user_metadata: Json | null;
          version: string;
        };
        Insert: {
          bucket_id: string;
          created_at?: string;
          id: string;
          in_progress_size?: number;
          key: string;
          metadata?: Json | null;
          owner_id?: string | null;
          upload_signature: string;
          user_metadata?: Json | null;
          version: string;
        };
        Update: {
          bucket_id?: string;
          created_at?: string;
          id?: string;
          in_progress_size?: number;
          key?: string;
          metadata?: Json | null;
          owner_id?: string | null;
          upload_signature?: string;
          user_metadata?: Json | null;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: 's3_multipart_uploads_bucket_id_fkey';
            columns: ['bucket_id'];
            isOneToOne: false;
            referencedRelation: 'buckets';
            referencedColumns: ['id'];
          },
        ];
      };
      s3_multipart_uploads_parts: {
        Row: {
          bucket_id: string;
          created_at: string;
          etag: string;
          id: string;
          key: string;
          owner_id: string | null;
          part_number: number;
          size: number;
          upload_id: string;
          version: string;
        };
        Insert: {
          bucket_id: string;
          created_at?: string;
          etag: string;
          id?: string;
          key: string;
          owner_id?: string | null;
          part_number: number;
          size?: number;
          upload_id: string;
          version: string;
        };
        Update: {
          bucket_id?: string;
          created_at?: string;
          etag?: string;
          id?: string;
          key?: string;
          owner_id?: string | null;
          part_number?: number;
          size?: number;
          upload_id?: string;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: 's3_multipart_uploads_parts_bucket_id_fkey';
            columns: ['bucket_id'];
            isOneToOne: false;
            referencedRelation: 'buckets';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 's3_multipart_uploads_parts_upload_id_fkey';
            columns: ['upload_id'];
            isOneToOne: false;
            referencedRelation: 's3_multipart_uploads';
            referencedColumns: ['id'];
          },
        ];
      };
      vector_indexes: {
        Row: {
          bucket_id: string;
          created_at: string;
          data_type: string;
          dimension: number;
          distance_metric: string;
          id: string;
          metadata_configuration: Json | null;
          name: string;
          updated_at: string;
        };
        Insert: {
          bucket_id: string;
          created_at?: string;
          data_type: string;
          dimension: number;
          distance_metric: string;
          id?: string;
          metadata_configuration?: Json | null;
          name: string;
          updated_at?: string;
        };
        Update: {
          bucket_id?: string;
          created_at?: string;
          data_type?: string;
          dimension?: number;
          distance_metric?: string;
          id?: string;
          metadata_configuration?: Json | null;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vector_indexes_bucket_id_fkey';
            columns: ['bucket_id'];
            isOneToOne: false;
            referencedRelation: 'buckets_vectors';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      allow_any_operation: {
        Args: { expected_operations: string[] };
        Returns: boolean;
      };
      allow_only_operation: {
        Args: { expected_operation: string };
        Returns: boolean;
      };
      can_insert_object: {
        Args: { bucketid: string; metadata: Json; name: string; owner: string };
        Returns: undefined;
      };
      extension: { Args: { name: string }; Returns: string };
      filename: { Args: { name: string }; Returns: string };
      foldername: { Args: { name: string }; Returns: string[] };
      get_common_prefix: {
        Args: { p_delimiter: string; p_key: string; p_prefix: string };
        Returns: string;
      };
      get_size_by_bucket: {
        Args: never;
        Returns: {
          bucket_id: string;
          size: number;
        }[];
      };
      list_multipart_uploads_with_delimiter: {
        Args: {
          bucket_id: string;
          delimiter_param: string;
          max_keys?: number;
          next_key_token?: string;
          next_upload_token?: string;
          prefix_param: string;
        };
        Returns: {
          created_at: string;
          id: string;
          key: string;
        }[];
      };
      list_objects_with_delimiter: {
        Args: {
          _bucket_id: string;
          delimiter_param: string;
          max_keys?: number;
          next_token?: string;
          prefix_param: string;
          sort_order?: string;
          start_after?: string;
        };
        Returns: {
          created_at: string;
          id: string;
          last_accessed_at: string;
          metadata: Json;
          name: string;
          updated_at: string;
        }[];
      };
      operation: { Args: never; Returns: string };
      search: {
        Args: {
          bucketname: string;
          levels?: number;
          limits?: number;
          offsets?: number;
          prefix: string;
          search?: string;
          sortcolumn?: string;
          sortorder?: string;
        };
        Returns: {
          created_at: string;
          id: string;
          last_accessed_at: string;
          metadata: Json;
          name: string;
          updated_at: string;
        }[];
      };
      search_by_timestamp: {
        Args: {
          p_bucket_id: string;
          p_level: number;
          p_limit: number;
          p_prefix: string;
          p_sort_column: string;
          p_sort_column_after: string;
          p_sort_order: string;
          p_start_after: string;
        };
        Returns: {
          created_at: string;
          id: string;
          key: string;
          last_accessed_at: string;
          metadata: Json;
          name: string;
          updated_at: string;
        }[];
      };
      search_v2: {
        Args: {
          bucket_name: string;
          levels?: number;
          limits?: number;
          prefix: string;
          sort_column?: string;
          sort_column_after?: string;
          sort_order?: string;
          start_after?: string;
        };
        Returns: {
          created_at: string;
          id: string;
          key: string;
          last_accessed_at: string;
          metadata: Json;
          name: string;
          updated_at: string;
        }[];
      };
    };
    Enums: {
      buckettype: 'STANDARD' | 'ANALYTICS' | 'VECTOR';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      notification_type: [
        'ASSIGNMENT',
        'MESSAGE',
        'BOOKING',
        'PAYMENT',
        'SYSTEM',
        'PROFILE',
        'PASSWORD',
        'SESSION_UPDATE',
        'TUTOR_ASSIGNMENT',
      ],
      user_role: ['ADMIN', 'TUTOR', 'STUDENT', 'PARENT'],
    },
  },
  storage: {
    Enums: {
      buckettype: ['STANDARD', 'ANALYTICS', 'VECTOR'],
    },
  },
} as const;
