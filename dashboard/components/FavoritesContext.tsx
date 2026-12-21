"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";

type FavoritesContextValue = {
  approved: boolean;
  isFavorited: (itemId: number) => boolean;
  toggle: (itemId: number) => void;
};

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({
  approved,
  userId,
  initialIds,
  children,
}: {
  approved: boolean;
  userId: string | null;
  initialIds: number[];
  children: ReactNode;
}) {
  const [ids, setIds] = useState<Set<number>>(() => new Set(initialIds));

  const toggle = useCallback(
    (itemId: number) => {
      if (!userId) return;
      const wasFavorited = ids.has(itemId);
      setIds((prev) => {
        const next = new Set(prev);
        if (wasFavorited) next.delete(itemId);
        else next.add(itemId);
        return next;
      });
      // supabase-js의 쿼리 빌더는 lazy thenable이라 .then()/await 없이 호출만 하면
      // 실제 fetch가 나가지 않음 - 반드시 .then()을 걸어야 요청이 실행된다.
      if (wasFavorited) {
        void supabase.from("favorites").delete().eq("item_id", itemId).then();
      } else {
        void supabase.from("favorites").insert({ user_id: userId, item_id: itemId }).then();
      }
    },
    [userId, ids]
  );

  const isFavorited = useCallback((itemId: number) => ids.has(itemId), [ids]);

  return (
    <FavoritesContext.Provider value={{ approved, isFavorited, toggle }}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  return useContext(FavoritesContext);
}
