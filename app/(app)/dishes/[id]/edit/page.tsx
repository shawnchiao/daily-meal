import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { DishForm } from "@/components/dish-form";
import { getSession } from "@/lib/auth/session";
import { getDish, listMethods } from "@/lib/dishes/queries";
import { getDishSauces } from "@/lib/sauces/queries";
import type { Nutrition, Rating } from "@/lib/dishes/meta";

export const metadata: Metadata = { title: "編輯菜" };

export default function EditDishPage({ params }: PageProps<"/dishes/[id]/edit">) {
  return (
    <div className="space-y-4">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <EditContent params={params} />
      </Suspense>
    </div>
  );
}

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, householdId } = await getSession();
  const [dish, methods, { links, sauces }] = await Promise.all([
    getDish(supabase, id),
    listMethods(supabase, householdId),
    getDishSauces(supabase, householdId, id),
  ]);
  if (!dish) notFound();
  return (
    <>
      <Link href={`/dishes/${id}`} className="-ml-1 inline-flex items-center text-sm text-muted-foreground">
        <ChevronLeft className="size-4" />
        {dish.name}
      </Link>
      <h1 className="text-xl font-semibold">編輯菜</h1>
      <DishForm
        householdId={householdId}
        methodOptions={methods}
        dishId={dish.id}
        sauceLabels={links.map((l) => l.label)}
        sauces={sauces}
        linkedSauceIds={links.map((l) => l.sauce.id)}
        initial={{
          name: dish.name,
          protein: dish.protein,
          veg: dish.veg,
          is_staple: dish.is_staple,
          is_soup: dish.is_soup,
          is_quick: dish.is_quick,
          methods: dish.methods,
          ingredients: dish.ingredients,
          optional_ingredients: dish.optional_ingredients,
          seasonings: dish.seasonings,
          optional_seasonings: dish.optional_seasonings,
          rating: dish.rating as Rating,
          nutrition: dish.nutrition as Nutrition | null,
        }}
      />
    </>
  );
}
