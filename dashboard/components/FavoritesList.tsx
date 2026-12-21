"use client";

import type { Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import type { Item } from "@/lib/types";
import { useFavorites } from "./FavoritesContext";
import ItemCard from "./ItemCard";

export default function FavoritesList({ items, locale }: { items: Item[]; locale: Locale }) {
  const favorites = useFavorites();
  const visible = items.filter((item) => favorites?.isFavorited(item.id) ?? true);

  if (visible.length === 0) {
    return <p className="text-sm text-neutral-500 dark:text-neutral-400">{t(locale, "mypageEmpty")}</p>;
  }

  return (
    <div className="space-y-4">
      {visible.map((item) => (
        <ItemCard key={item.id} item={item} locale={locale} />
      ))}
    </div>
  );
}
