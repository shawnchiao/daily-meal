type Filterable = {
  name: string;
  category: string;
  methods: string[];
  ingredients: string[];
  rating: string;
};

export type DishFilter = { query?: string; category?: string; method?: string; rating?: string };

/** 依名稱／食材關鍵字、分類、烹飪方式、評分篩選；條件同時成立 */
export function filterDishes<T extends Filterable>(dishes: T[], filter: DishFilter): T[] {
  const q = filter.query?.trim().toLowerCase() ?? "";
  return dishes.filter(
    (d) =>
      (!q || d.name.toLowerCase().includes(q) || d.ingredients.some((i) => i.toLowerCase().includes(q))) &&
      (!filter.category || filter.category === "all" || d.category === filter.category) &&
      (!filter.method || d.methods.includes(filter.method)) &&
      (!filter.rating || d.rating === filter.rating),
  );
}
