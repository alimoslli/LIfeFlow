"use client";
import { usePathname } from "next/navigation";
import { BrandLockup } from "@/components/brand/brand-mark";

/** The mark with its name. The Support page already speaks as Skylings; the other legal pages say LifeFlow until the one planned rename. */
export function LegalBrand() {
  const path = usePathname();
  return <BrandLockup markClassName="h-9 w-9" name={path === "/support" ? "Skylings" : "LifeFlow"} />;
}
