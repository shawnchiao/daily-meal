
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "custom_methods": {
                  Row: {
                    "household_id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "household_id": string,"name": string
                  }
                  Update: {
                    "household_id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "custom_methods_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"dish_sauces": {
                  Row: {
                    "created_at": string,"dish_id": string,"item_name": string,"required": boolean,"sauce_id": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dish_id": string,"item_name": string,"required": boolean,"sauce_id": string,"version_id": string
                  }
                  Update: {
                    "created_at"?: string,"dish_id"?: string,"item_name"?: string,"required"?: boolean,"sauce_id"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dish_sauces_dish_id_fkey"
      columns: ["dish_id"]
isOneToOne: false
      referencedRelation: "dishes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dish_sauces_sauce_id_fkey"
      columns: ["sauce_id"]
isOneToOne: false
      referencedRelation: "sauces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dish_sauces_version_id_sauce_id_fkey"
      columns: ["version_id","sauce_id"]
isOneToOne: false
      referencedRelation: "sauce_versions"
      referencedColumns: ["id","sauce_id"]
    }
                  ]
                },"dishes": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"household_id": string,"id": string,"image_path": string | null,"image_requested_at": string | null,"image_source": string | null,"image_status": string,"ingredients": (string)[],"is_quick": boolean,"is_soup": boolean,"is_staple": boolean,"methods": (string)[],"name": string,"nutrition": Json | null,"optional_ingredients": (string)[],"optional_seasonings": (string)[],"protein": number,"rating": string,"seasonings": (string)[],"updated_at": string,"veg": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"household_id": string,"id"?: string,"image_path"?: string | null,"image_requested_at"?: string | null,"image_source"?: string | null,"image_status"?: string,"ingredients"?: (string)[],"is_quick"?: boolean,"is_soup"?: boolean,"is_staple"?: boolean,"methods"?: (string)[],"name": string,"nutrition"?: Json | null,"optional_ingredients"?: (string)[],"optional_seasonings"?: (string)[],"protein"?: number,"rating"?: string,"seasonings"?: (string)[],"updated_at"?: string,"veg"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"household_id"?: string,"id"?: string,"image_path"?: string | null,"image_requested_at"?: string | null,"image_source"?: string | null,"image_status"?: string,"ingredients"?: (string)[],"is_quick"?: boolean,"is_soup"?: boolean,"is_staple"?: boolean,"methods"?: (string)[],"name"?: string,"nutrition"?: Json | null,"optional_ingredients"?: (string)[],"optional_seasonings"?: (string)[],"protein"?: number,"rating"?: string,"seasonings"?: (string)[],"updated_at"?: string,"veg"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "dishes_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"household_members": {
                  Row: {
                    "household_id": string,"joined_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "household_id": string,"joined_at"?: string,"user_id": string
                  }
                  Update: {
                    "household_id"?: string,"joined_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_members_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"households": {
                  Row: {
                    "created_at": string,"id": string,"invite_code": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"invite_code": string,"name"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"invite_code"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"meal_dishes": {
                  Row: {
                    "dish_id": string | null,"dish_name_snapshot": string,"id": string,"meal_id": string,"note": string | null,"rating": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "dish_id"?: string | null,"dish_name_snapshot": string,"id"?: string,"meal_id": string,"note"?: string | null,"rating"?: string | null
                  }
                  Update: {
                    "dish_id"?: string | null,"dish_name_snapshot"?: string,"id"?: string,"meal_id"?: string,"note"?: string | null,"rating"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_dishes_dish_id_fkey"
      columns: ["dish_id"]
isOneToOne: false
      referencedRelation: "dishes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_dishes_meal_id_fkey"
      columns: ["meal_id"]
isOneToOne: false
      referencedRelation: "meals"
      referencedColumns: ["id"]
    }
                  ]
                },"meals": {
                  Row: {
                    "created_at": string,"date": string,"eat_out_note": string | null,"household_id": string,"id": string,"kind": string,"rating_prompt_dismissed": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"eat_out_note"?: string | null,"household_id": string,"id"?: string,"kind": string,"rating_prompt_dismissed"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"eat_out_note"?: string | null,"household_id"?: string,"id"?: string,"kind"?: string,"rating_prompt_dismissed"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "meals_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"sauce_versions": {
                  Row: {
                    "created_at": string,"id": string,"ingredients": (string)[],"label": string,"notes": string | null,"optional_ingredients": (string)[],"optional_seasonings": (string)[],"sauce_id": string,"seasonings": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"ingredients"?: (string)[],"label": string,"notes"?: string | null,"optional_ingredients"?: (string)[],"optional_seasonings"?: (string)[],"sauce_id": string,"seasonings"?: (string)[]
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"ingredients"?: (string)[],"label"?: string,"notes"?: string | null,"optional_ingredients"?: (string)[],"optional_seasonings"?: (string)[],"sauce_id"?: string,"seasonings"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "sauce_versions_sauce_id_fkey"
      columns: ["sauce_id"]
isOneToOne: false
      referencedRelation: "sauces"
      referencedColumns: ["id"]
    }
                  ]
                },"sauces": {
                  Row: {
                    "created_at": string,"default_version_id": string,"household_id": string,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_version_id": string,"household_id": string,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"default_version_id"?: string,"household_id"?: string,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sauces_default_version_fk"
      columns: ["default_version_id"]
isOneToOne: false
      referencedRelation: "sauce_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sauces_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "dish_last_eaten": {
                  Row: {
                    "dish_id": string | null,"last_eaten": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "meal_dishes_dish_id_fkey"
      columns: ["dish_id"]
isOneToOne: false
      referencedRelation: "dishes"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "copy_sauce_version":
{ Args: { "p_label": string,"p_source": string }; Returns: string
                           },
"create_household":
{ Args: { "household_name"?: string }; Returns: string
                           },
"create_household_sauce":
{ Args: { "p_household": string,"p_ingredients": (string)[],"p_name": string,"p_optional_ingredients": (string)[],"p_optional_seasonings": (string)[],"p_seasonings": (string)[] }; Returns: string
                           },
"create_sauce":
{ Args: { "p_dish": string,"p_ingredients": (string)[],"p_name": string,"p_optional_ingredients": (string)[],"p_optional_seasonings": (string)[],"p_replace"?: string,"p_required"?: boolean,"p_seasonings": (string)[] }; Returns: string
                           },
"create_sauce_version":
{ Args: { "p_dish": string,"p_label": string,"p_source": string }; Returns: string
                           },
"delete_sauce":
{ Args: { "p_sauce": string }; Returns: undefined
                           },
"delete_sauce_version":
{ Args: { "p_version": string }; Returns: number
                           },
"generate_invite_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"is_household_member":
{ Args: { "hid": string }; Returns: boolean
                           },
"is_member_of_folder":
{ Args: { "object_name": string }; Returns: boolean
                           },
"join_household":
{ Args: { "code": string }; Returns: string
                           },
"link_sauce":
{ Args: { "p_dish": string,"p_replace"?: string,"p_required"?: boolean,"p_sauce": string }; Returns: undefined
                           },
"link_sauce_to_all":
{ Args: { "p_item": string,"p_sauce": string }; Returns: number
                           },
"rename_sauce":
{ Args: { "p_name": string,"p_sauce": string }; Returns: undefined
                           },
"unlink_sauce":
{ Args: { "p_dish": string,"p_sauce": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
