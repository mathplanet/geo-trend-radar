"use client";

import Link from "next/link";
import { useState } from "react";
import { formatWeekRange } from "@/lib/queries";

/** 뉴스레터(/newsletter/[week]) 전용 주차 선택 팝업 - 다이제스트 탭의 WeekSidebar(좌측
 * 고정)와 달리, 화면이 탭 전환형이라 옆에 목록을 둘 공간이 애매해서 우측 상단에 작은
 * 버튼+드롭다운으로 대신한다. */
export default function WeekPicker({
  weeks,
  currentWeek,
  basePath = "/newsletter",
}: {
  weeks: string[];
  currentWeek: string;
  basePath?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
      >
        {currentWeek}
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 text-neutral-400">
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 max-h-80 w-44 overflow-y-auto rounded-lg border border-neutral-200 bg-white p-1 shadow-lg dark:border-neutral-800 dark:bg-neutral-900">
            {weeks.map((week) => {
              const active = week === currentWeek;
              return (
                <Link
                  key={week}
                  href={`${basePath}/${week}`}
                  onClick={() => setOpen(false)}
                  className={`block rounded-md px-2.5 py-1.5 transition-colors ${
                    active
                      ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                      : "text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  }`}
                >
                  <div className="text-sm font-medium">{week}</div>
                  <div className="text-xs text-neutral-400 dark:text-neutral-500">
                    {formatWeekRange(week)}
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
