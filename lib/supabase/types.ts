import type { Database } from "./database.types";

type Tables = Database["public"]["Tables"];
export type DishRow = Tables["dishes"]["Row"];
export type MealRow = Tables["meals"]["Row"];
export type MealDishRow = Tables["meal_dishes"]["Row"];
