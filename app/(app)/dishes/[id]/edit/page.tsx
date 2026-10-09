import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { DishForm } from "@/components/dish-form";
import { getSession } from "@/lib/auth/session";
import { getDish, listMethods } from "@/lib/dishes/queries";
import type { Category, Nutrition, Rating } from "@/lib/dishes/meta";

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
  const [dish, methods] = await Promise.all([getDish(supabase, id), listMethods(supabase, householdId)]);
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
        initial={{
          name: dish.name,
          category: dish.category as Category,
          methods: dish.methods,
          ingredients: dish.ingredients,
          rating: dish.rating as Rating,
          nutrition: dish.nutrition as Nutrition | null,
        }}
      />
    </>
  );
}
