"use client";
import { useRouter } from "next/navigation";
import { PixelIcon } from "@/components/pixel/pixel-icon";

/** The same soft round button with the pixel arrow as every page's way back (components/shell/mobile-chrome.tsx), never a blue link. */
export function NotFoundBack({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
      className="tap flex h-11 w-11 items-center justify-center rounded-full bg-surface text-text-2 shadow-soft"
    >
      <PixelIcon name="back" className="h-[1.125rem] w-[1.125rem]" />
    </button>
  );
}
