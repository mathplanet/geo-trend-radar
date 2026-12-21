"use client";

import { useFavorites } from "./FavoritesContext";

export default function FavoriteButton({ itemId }: { itemId: number }) {
  const favorites = useFavorites();
  if (!favorites?.approved) return null;

  const active = favorites.isFavorited(itemId);

  return (
    <button
      type="button"
      onClick={() => favorites.toggle(itemId)}
      aria-pressed={active}
      className={`shrink-0 rounded px-1 py-0.5 text-base leading-none transition-colors ${
        active
          ? "text-amber-500 hover:text-amber-600"
          : "text-neutral-400 hover:bg-neutral-100 hover:text-amber-500 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-amber-400"
      }`}
    >
      {active ? "★" : "☆"}
    </button>
  );
}
