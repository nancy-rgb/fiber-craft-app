import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ProjectCategory } from "@/lib/types/project";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatProjectCategory(category: ProjectCategory) {
  return category.replaceAll("-", " ");
}
