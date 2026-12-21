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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      absences: {
        Row: {
          created_at: string
          employee_id: string
          end_date: string
          id: string
          note: string | null
          start_date: string
          type: Database["public"]["Enums"]["absence_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          end_date: string
          id?: string
          note?: string | null
          start_date: string
          type?: Database["public"]["Enums"]["absence_type"]
        }
        Update: {
          created_at?: string
          employee_id?: string
          end_date?: string
          id?: string
          note?: string | null
          start_date?: string
          type?: Database["public"]["Enums"]["absence_type"]
        }
        Relationships: [
          {
            foreignKeyName: "absences_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_holidays: {
        Row: {
          created_at: string
          date: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      department_shifts: {
        Row: {
          created_at: string
          department_id: string
          end_time: string
          id: string
          min_staff_by_day: number[] | null
          name: string
          required: boolean
          sort_order: number
          start_time: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department_id: string
          end_time: string
          id?: string
          min_staff_by_day?: number[] | null
          name?: string
          required?: boolean
          sort_order?: number
          start_time: string
        }
        Update: {
          created_at?: string
          department_id?: string
          end_time?: string
          id?: string
          min_staff_by_day?: number[] | null
          name?: string
          required?: boolean
          sort_order?: number
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "department_shifts_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      department_supervisors: {
        Row: {
          created_at: string
          department_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          department_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "department_supervisors_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          assignment_priority: string[]
          color: string
          compensatory_days: number[] | null
          created_at: string
          day_end: string
          day_start: string
          early_end: string
          early_start: string
          email_enabled: boolean
          email_recipients: string[]
          forecast_basis: string
          holiday_region: string
          holiday_staff: number
          id: string
          late_end: string
          late_start: string
          max_staff: number | null
          min_staff: number[]
          name: string
          off_days: string
          parent_id: string | null
          rotation: boolean
          rotation_start: string | null
          rotation_strategy: string
          season_months: number[]
          shift_blocks: number[]
          shift_hours: number
          shift_starts: string[]
          units_per_staff: number
          week_start: number
          winter_early_start: string | null
          work_days: number[]
        }
        ComputedFields: never
        Insert: {
          assignment_priority?: string[]
          color?: string
          compensatory_days?: number[] | null
          created_at?: string
          day_end?: string
          day_start?: string
          early_end?: string
          early_start?: string
          email_enabled?: boolean
          email_recipients?: string[]
          forecast_basis?: string
          holiday_region?: string
          holiday_staff?: number
          id?: string
          late_end?: string
          late_start?: string
          max_staff?: number | null
          min_staff?: number[]
          name: string
          off_days?: string
          parent_id?: string | null
          rotation?: boolean
          rotation_start?: string | null
          rotation_strategy?: string
          season_months?: number[]
          shift_blocks?: number[]
          shift_hours?: number
          shift_starts?: string[]
          units_per_staff?: number
          week_start?: number
          winter_early_start?: string | null
          work_days?: number[]
        }
        Update: {
          assignment_priority?: string[]
          color?: string
          compensatory_days?: number[] | null
          created_at?: string
          day_end?: string
          day_start?: string
          early_end?: string
          early_start?: string
          email_enabled?: boolean
          email_recipients?: string[]
          forecast_basis?: string
          holiday_region?: string
          holiday_staff?: number
          id?: string
          late_end?: string
          late_start?: string
          max_staff?: number | null
          min_staff?: number[]
          name?: string
          off_days?: string
          parent_id?: string | null
          rotation?: boolean
          rotation_start?: string | null
          rotation_strategy?: string
          season_months?: number[]
          shift_blocks?: number[]
          shift_hours?: number
          shift_starts?: string[]
          units_per_staff?: number
          week_start?: number
          winter_early_start?: string | null
          work_days?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "departments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      direct_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          read_at: string | null
          recipient_id: string
          recipient_name: string
          sender_id: string
          sender_name: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id: string
          recipient_name?: string
          sender_id?: string
          sender_name?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id?: string
          recipient_name?: string
          sender_id?: string
          sender_name?: string
        }
        Relationships: []
      }
      duties: {
        Row: {
          color: string
          created_at: string
          id: string
          kind: string
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          kind?: string
          name: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          kind?: string
          name?: string
        }
        Relationships: []
      }
      employees: {
        Row: {
          active: boolean
          availability: Json | null
          color: string
          compensatory_days: number[] | null
          created_at: string
          day_hours: Json | null
          default_end: string | null
          default_start: string | null
          department_id: string | null
          fixed_weekend: boolean | null
          holiday_region: string
          hours_rule: string
          id: string
          is_leader: boolean
          manual_only: boolean
          max_hours: number | null
          name: string
          off_days: string | null
          position: string | null
          position_type: string | null
          rotation_order: number | null
          schedule_role: string
          shift_times: Json | null
          user_id: string | null
          username: string | null
          weekly_hours: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          availability?: Json | null
          color?: string
          compensatory_days?: number[] | null
          created_at?: string
          day_hours?: Json | null
          default_end?: string | null
          default_start?: string | null
          department_id?: string | null
          fixed_weekend?: boolean | null
          holiday_region?: string
          hours_rule?: string
          id?: string
          is_leader?: boolean
          manual_only?: boolean
          max_hours?: number | null
          name: string
          off_days?: string | null
          position?: string | null
          position_type?: string | null
          rotation_order?: number | null
          schedule_role?: string
          shift_times?: Json | null
          user_id?: string | null
          username?: string | null
          weekly_hours?: number | null
        }
        Update: {
          active?: boolean
          availability?: Json | null
          color?: string
          compensatory_days?: number[] | null
          created_at?: string
          day_hours?: Json | null
          default_end?: string | null
          default_start?: string | null
          department_id?: string | null
          fixed_weekend?: boolean | null
          holiday_region?: string
          hours_rule?: string
          id?: string
          is_leader?: boolean
          manual_only?: boolean
          max_hours?: number | null
          name?: string
          off_days?: string | null
          position?: string | null
          position_type?: string | null
          rotation_order?: number | null
          schedule_role?: string
          shift_times?: Json | null
          user_id?: string | null
          username?: string | null
          weekly_hours?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      hotel_mail_settings: {
        Row: {
          host: string
          id: number
          password_ciphertext: string
          port: number
          security: string
          sender_email: string
          sender_name: string
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          host: string
          id?: number
          password_ciphertext: string
          port: number
          security: string
          sender_email: string
          sender_name: string
          updated_at?: string
          username: string
        }
        Update: {
          host?: string
          id?: number
          password_ciphertext?: string
          port?: number
          security?: string
          sender_email?: string
          sender_name?: string
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      hotel_rooms: {
        Row: {
          ada: boolean
          arrival_date: string | null
          category: string
          checkout_at: string | null
          connecting_room: string | null
          departure_date: string | null
          dnd: boolean
          dnd_since: string | null
          floor: number
          id: string
          inspected_at: string | null
          number: string
          pet: boolean
          pet_present: boolean
          service_deferred_since: string | null
          status: string
          updated_at: string
          wing: string
        }
        ComputedFields: never
        Insert: {
          ada?: boolean
          arrival_date?: string | null
          category?: string
          checkout_at?: string | null
          connecting_room?: string | null
          departure_date?: string | null
          dnd?: boolean
          dnd_since?: string | null
          floor?: number
          id?: string
          inspected_at?: string | null
          number: string
          pet?: boolean
          pet_present?: boolean
          service_deferred_since?: string | null
          status?: string
          updated_at?: string
          wing?: string
        }
        Update: {
          ada?: boolean
          arrival_date?: string | null
          category?: string
          checkout_at?: string | null
          connecting_room?: string | null
          departure_date?: string | null
          dnd?: boolean
          dnd_since?: string | null
          floor?: number
          id?: string
          inspected_at?: string | null
          number?: string
          pet?: boolean
          pet_present?: boolean
          service_deferred_since?: string | null
          status?: string
          updated_at?: string
          wing?: string
        }
        Relationships: []
      }
      housekeeping_calls: {
        Row: {
          completed_at: string | null
          completed_by: string | null
          completer_name: string | null
          created_at: string
          id: string
          location: string
          note: string
          reported_by: string
          reporter_name: string
          status: string
          target: string
          title: string
          urgent: boolean
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completed_by?: string | null
          completer_name?: string | null
          created_at?: string
          id?: string
          location: string
          note?: string
          reported_by?: string
          reporter_name?: string
          status?: string
          target?: string
          title: string
          urgent?: boolean
        }
        Update: {
          completed_at?: string | null
          completed_by?: string | null
          completer_name?: string | null
          created_at?: string
          id?: string
          location?: string
          note?: string
          reported_by?: string
          reporter_name?: string
          status?: string
          target?: string
          title?: string
          urgent?: boolean
        }
        Relationships: []
      }
      housekeeping_tasks: {
        Row: {
          cart: string
          completed_at: string | null
          date: string
          employee_ids: string[]
          id: string
          minutes: number
          room_id: string
          service: string
        }
        ComputedFields: never
        Insert: {
          cart: string
          completed_at?: string | null
          date: string
          employee_ids?: string[]
          id?: string
          minutes?: number
          room_id: string
          service: string
        }
        Update: {
          cart?: string
          completed_at?: string | null
          date?: string
          employee_ids?: string[]
          id?: string
          minutes?: number
          room_id?: string
          service?: string
        }
        Relationships: [
          {
            foreignKeyName: "housekeeping_tasks_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "hotel_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          assigned_to_user_id: string | null
          category: string
          created_at: string
          current_holder_name: string | null
          current_mileage_or_hours: number | null
          department: string
          description: string
          id: string
          is_discontinued: boolean
          last_service_date: string | null
          name: string
          next_service_date: string | null
          next_service_mileage_or_hours: number | null
          quantity_in_stock: number
          reorder_notified_at: string | null
          reorder_quantity: number
          reorder_threshold: number
          service_interval_days: number | null
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to_user_id?: string | null
          category: string
          created_at?: string
          current_holder_name?: string | null
          current_mileage_or_hours?: number | null
          department?: string
          description?: string
          id?: string
          is_discontinued?: boolean
          last_service_date?: string | null
          name: string
          next_service_date?: string | null
          next_service_mileage_or_hours?: number | null
          quantity_in_stock?: number
          reorder_notified_at?: string | null
          reorder_quantity?: number
          reorder_threshold?: number
          service_interval_days?: number | null
          unit_price?: number
          updated_at?: string
        }
        Update: {
          assigned_to_user_id?: string | null
          category?: string
          created_at?: string
          current_holder_name?: string | null
          current_mileage_or_hours?: number | null
          department?: string
          description?: string
          id?: string
          is_discontinued?: boolean
          last_service_date?: string | null
          name?: string
          next_service_date?: string | null
          next_service_mileage_or_hours?: number | null
          quantity_in_stock?: number
          reorder_notified_at?: string | null
          reorder_quantity?: number
          reorder_threshold?: number
          service_interval_days?: number | null
          unit_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      inventory_transactions: {
        Row: {
          created_at: string
          id: string
          item_id: string
          location_or_purpose: string
          maintenance_request_id: string | null
          quantity_change: number
          room_id: string | null
          transaction_type: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          location_or_purpose?: string
          maintenance_request_id?: string | null
          quantity_change?: number
          room_id?: string | null
          transaction_type: string
          user_id: string
          user_name: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          location_or_purpose?: string
          maintenance_request_id?: string | null
          quantity_change?: number
          room_id?: string | null
          transaction_type?: string
          user_id?: string
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transactions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_maintenance_request_id_fkey"
            columns: ["maintenance_request_id"]
            isOneToOne: false
            referencedRelation: "maintenance_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "hotel_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_requests: {
        Row: {
          assignee_ids: string[]
          created_at: string
          description: string
          finished_at: string | null
          finished_by: string | null
          finisher_name: string | null
          id: string
          location: string
          photo_paths: string[]
          priority: string
          progress: string
          reported_by: string
          reporter_name: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_ids?: string[]
          created_at?: string
          description?: string
          finished_at?: string | null
          finished_by?: string | null
          finisher_name?: string | null
          id?: string
          location: string
          photo_paths?: string[]
          priority?: string
          progress?: string
          reported_by?: string
          reporter_name?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_ids?: string[]
          created_at?: string
          description?: string
          finished_at?: string | null
          finished_by?: string | null
          finisher_name?: string | null
          id?: string
          location?: string
          photo_paths?: string[]
          priority?: string
          progress?: string
          reported_by?: string
          reporter_name?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      meter_readings: {
        Row: {
          id: string
          meter_type: string
          note: string
          photo_proof: string | null
          reading_value: number
          recorded_at: string
          recorded_by: string
          recorder_name: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          meter_type: string
          note?: string
          photo_proof?: string | null
          reading_value: number
          recorded_at?: string
          recorded_by?: string
          recorder_name?: string
          unit: string
        }
        Update: {
          id?: string
          meter_type?: string
          note?: string
          photo_proof?: string | null
          reading_value?: number
          recorded_at?: string
          recorded_by?: string
          recorder_name?: string
          unit?: string
        }
        Relationships: []
      }
      notification_deliveries: {
        Row: {
          attempts: number
          callback_token: string
          created_at: string
          event_key: string
          id: string
          kind: string
          recipient_email: string | null
          record_id: string
          result_code: string | null
          state: string
          subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          callback_token?: string
          created_at?: string
          event_key: string
          id?: string
          kind: string
          recipient_email?: string | null
          record_id: string
          result_code?: string | null
          state?: string
          subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          callback_token?: string
          created_at?: string
          event_key?: string
          id?: string
          kind?: string
          recipient_email?: string | null
          record_id?: string
          result_code?: string | null
          state?: string
          subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "push_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      occupancy_forecast: {
        Row: {
          arrivals: number
          date: string
          due_outs: number
          occ_pct: number
          occ_rooms: number
          ooo: number
          total_rooms: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arrivals?: number
          date: string
          due_outs?: number
          occ_pct?: number
          occ_rooms?: number
          ooo?: number
          total_rooms?: number
          updated_at?: string
        }
        Update: {
          arrivals?: number
          date?: string
          due_outs?: number
          occ_pct?: number
          occ_rooms?: number
          ooo?: number
          total_rooms?: number
          updated_at?: string
        }
        Relationships: []
      }
      overtime_approvals: {
        Row: {
          created_at: string
          employee_id: string
          extra_hours: number
          id: string
          note: string | null
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          extra_hours?: number
          id?: string
          note?: string | null
          week_start: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          extra_hours?: number
          id?: string
          note?: string | null
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "overtime_approvals_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_accounts: {
        Row: {
          email: string
        }
        ComputedFields: never
        Insert: {
          email: string
        }
        Update: {
          email?: string
        }
        Relationships: []
      }
      positions: {
        Row: {
          code: string
          created_at: string
          id: string
          max_hours: number
          normal_hours: number
          region: string
          rule: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          max_hours?: number
          normal_hours?: number
          region?: string
          rule?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          max_hours?: number
          normal_hours?: number
          region?: string
          rule?: string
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
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      recurring_completions: {
        Row: {
          completed_at: string
          completed_by: string
          completed_by_name: string
          id: string
          note: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          completed_by: string
          completed_by_name: string
          id?: string
          note?: string
          task_id: string
        }
        Update: {
          completed_at?: string
          completed_by?: string
          completed_by_name?: string
          id?: string
          note?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_completions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "recurring_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_tasks: {
        Row: {
          active: boolean
          assigned_employee_id: string | null
          category: string
          created_at: string
          created_by: string | null
          created_by_name: string
          id: string
          interval_unit: string
          interval_value: number
          last_completed_at: string | null
          last_reminder_on: string | null
          location: string
          next_due_date: string
          title: string
          updated_at: string
          updated_by: string | null
          updated_by_name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          assigned_employee_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          id?: string
          interval_unit: string
          interval_value: number
          last_completed_at?: string | null
          last_reminder_on?: string | null
          location?: string
          next_due_date: string
          title: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string
        }
        Update: {
          active?: boolean
          assigned_employee_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          id?: string
          interval_unit?: string
          interval_value?: number
          last_completed_at?: string | null
          last_reminder_on?: string | null
          location?: string
          next_due_date?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_tasks_assigned_employee_id_fkey"
            columns: ["assigned_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      room_assets: {
        Row: {
          brand: string
          category: string
          created_at: string
          created_by: string
          created_by_name: string
          id: string
          installed_on: string | null
          last_service_date: string | null
          model: string
          name: string
          note: string
          room_id: string
          serial_number: string
          service_interval_months: number | null
          status: string
          updated_at: string
          updated_by: string
          updated_by_name: string
          warranty_until: string | null
        }
        ComputedFields: never
        Insert: {
          brand?: string
          category?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          id?: string
          installed_on?: string | null
          last_service_date?: string | null
          model?: string
          name: string
          note?: string
          room_id: string
          serial_number: string
          service_interval_months?: number | null
          status?: string
          updated_at?: string
          updated_by?: string
          updated_by_name?: string
          warranty_until?: string | null
        }
        Update: {
          brand?: string
          category?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          id?: string
          installed_on?: string | null
          last_service_date?: string | null
          model?: string
          name?: string
          note?: string
          room_id?: string
          serial_number?: string
          service_interval_months?: number | null
          status?: string
          updated_at?: string
          updated_by?: string
          updated_by_name?: string
          warranty_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "room_assets_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "hotel_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_checks: {
        Row: {
          checked_at: string
          checked_by: string
          checker_name: string
          created_at: string
          id: string
          item: string
          note: string
          room_id: string
          size: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          checked_by?: string
          checker_name?: string
          created_at?: string
          id?: string
          item: string
          note?: string
          room_id: string
          size?: string | null
          status: string
        }
        Update: {
          checked_at?: string
          checked_by?: string
          checker_name?: string
          created_at?: string
          id?: string
          item?: string
          note?: string
          room_id?: string
          size?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_checks_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "hotel_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_status_events: {
        Row: {
          changed_by: string
          created_at: string
          id: string
          room_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string
          created_at?: string
          id?: string
          room_id: string
          status: string
        }
        Update: {
          changed_by?: string
          created_at?: string
          id?: string
          room_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_status_events_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "hotel_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      safety_items: {
        Row: {
          created_at: string
          id: string
          inspector_name: string
          interval_months: number
          item_name: string
          kind: string
          last_inspection_date: string | null
          location: string
          next_due_date: string | null
          updated_at: string
          updated_by_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inspector_name?: string
          interval_months?: number
          item_name: string
          kind: string
          last_inspection_date?: string | null
          location: string
          next_due_date?: string | null
          updated_at?: string
          updated_by_name?: string
        }
        Update: {
          created_at?: string
          id?: string
          inspector_name?: string
          interval_months?: number
          item_name?: string
          kind?: string
          last_inspection_date?: string | null
          location?: string
          next_due_date?: string | null
          updated_at?: string
          updated_by_name?: string
        }
        Relationships: []
      }
      shift_presets: {
        Row: {
          created_at: string
          end_time: string
          id: string
          start_time: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          start_time: string
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          start_time?: string
        }
        Relationships: []
      }
      shifts: {
        Row: {
          created_at: string
          duty_id: string | null
          employee_id: string
          end_at: string
          id: string
          note: string | null
          start_at: string
          work_department_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duty_id?: string | null
          employee_id: string
          end_at: string
          id?: string
          note?: string | null
          start_at: string
          work_department_id?: string | null
        }
        Update: {
          created_at?: string
          duty_id?: string | null
          employee_id?: string
          end_at?: string
          id?: string
          note?: string | null
          start_at?: string
          work_department_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shifts_duty_id_fkey"
            columns: ["duty_id"]
            isOneToOne: false
            referencedRelation: "duties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_work_department_id_fkey"
            columns: ["work_department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_comments: {
        Row: {
          author_id: string
          author_name: string
          body: string
          created_at: string
          id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          author_name?: string
          body: string
          created_at?: string
          id?: string
          request_id: string
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supply_comments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "supply_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_permissions: {
        Row: {
          created_at: string
          granted_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          user_id?: string
        }
        Relationships: []
      }
      supply_requests: {
        Row: {
          attachment_paths: string[]
          buyer: string
          created_at: string
          department_id: string
          id: string
          item: string
          notes: string
          quantity: number
          requested_by: string
          requester_name: string
          status: string
          updated_at: string
          urgency: string
          vendor: string
        }
        ComputedFields: never
        Insert: {
          attachment_paths?: string[]
          buyer?: string
          created_at?: string
          department_id: string
          id?: string
          item: string
          notes?: string
          quantity: number
          requested_by?: string
          requester_name?: string
          status?: string
          updated_at?: string
          urgency?: string
          vendor?: string
        }
        Update: {
          attachment_paths?: string[]
          buyer?: string
          created_at?: string
          department_id?: string
          id?: string
          item?: string
          notes?: string
          quantity?: number
          requested_by?: string
          requester_name?: string
          status?: string
          updated_at?: string
          urgency?: string
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "supply_requests_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      team_feed: {
        Row: {
          author_id: string
          author_name: string
          body: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          author_name?: string
          body: string
          created_at?: string
          id?: string
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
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
      assign_supervisor: {
        Args: { _department_id: string; _email: string }
        Returns: undefined
      }
      can_access_rooms: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_edit_rooms: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_manage_employee: {
        Args: { _employee_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_housekeeping: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_manage_inventory: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_manage_supply: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_mark_room_dnd: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_read_department: {
        Args: { _department_id: string }
        Returns: boolean
      }
      can_read_employee: { Args: { _employee_id: string }; Returns: boolean }
      can_request_supply: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_work_maintenance: { Args: { _assign?: boolean }; Returns: boolean }
      claim_suite_delivery: {
        Args: { _id: string; _token: string }
        Returns: {
          attempts: number
          callback_token: string
          created_at: string
          event_key: string
          id: string
          kind: string
          recipient_email: string | null
          record_id: string
          result_code: string | null
          state: string
          subscription_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "notification_deliveries"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_recurring_task: {
        Args: { _id: string; _note?: string }
        Returns: {
          active: boolean
          assigned_employee_id: string | null
          category: string
          created_at: string
          created_by: string | null
          created_by_name: string
          id: string
          interval_unit: string
          interval_value: number
          last_completed_at: string | null
          last_reminder_on: string | null
          location: string
          next_due_date: string
          title: string
          updated_at: string
          updated_by: string | null
          updated_by_name: string
        }
        SetofOptions: {
          from: "*"
          to: "recurring_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      dispatch_receive: { Args: { _target: string }; Returns: boolean }
      dispatch_team: {
        Args: { _leaders?: boolean; _team: string }
        Returns: boolean
      }
      dm_contacts: { Args: Record<PropertyKey, never>; Returns: Json }
      dm_display_name: { Args: { _user: string }; Returns: string }
      enqueue_due_recurring_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      housekeeping_dispatch_access: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      is_owner: { Args: { _user_id: string }; Returns: boolean }
      list_admins: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          user_id: string
        }[]
      }
      list_supervisors: {
        Args: Record<PropertyKey, never>
        Returns: {
          department_id: string
          email: string
          id: string
        }[]
      }
      maintenance_workers: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      notification_recipient_allowed: {
        Args: { _kind: string; _target?: string; _user: string }
        Returns: boolean
      }
      process_inventory_transaction: {
        Args: {
          _item_id: string
          _location?: string
          _quantity?: number
          _request_id?: string
          _room_id?: string
          _type: string
        }
        Returns: {
          assigned_to_user_id: string | null
          category: string
          created_at: string
          current_holder_name: string | null
          current_mileage_or_hours: number | null
          department: string
          description: string
          id: string
          is_discontinued: boolean
          last_service_date: string | null
          name: string
          next_service_date: string | null
          next_service_mileage_or_hours: number | null
          quantity_in_stock: number
          reorder_notified_at: string | null
          reorder_quantity: number
          reorder_threshold: number
          service_interval_days: number | null
          unit_price: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "inventory_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      remove_admin: { Args: { _user_id: string }; Returns: undefined }
      remove_supervisor: { Args: { _id: string }; Returns: undefined }
      retry_suite_delivery: { Args: { _id: string }; Returns: boolean }
      supply_access: { Args: Record<PropertyKey, never>; Returns: Json }
      user_id_by_email: { Args: { _email: string }; Returns: string }
    }
    Enums: {
      absence_type: "urlaub" | "krank" | "sonstiges"
      app_role: "admin"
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
      absence_type: ["urlaub", "krank", "sonstiges"],
      app_role: ["admin"],
    },
  },
} as const
