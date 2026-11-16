import { createNavigation } from "next-intl/navigation"
import { routing } from "./routing"

/**
 * Use THESE instead of next/link and next/navigation: they keep the language in the address
 * (/ar/dashboard stays /ar/dashboard when you click a link, and /dashboard stays /dashboard).
 */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)
