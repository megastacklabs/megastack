import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query"
import type { ProductSearchResult } from "@workspace/contracts"
import { api } from "./api"

const PAGE_SIZE = 10

/**
 * The product search: the web's answers, one more page each time the list is scrolled to its end. A newer search
 * cancels the older request (`signal`), and the old results stay on screen until the new ones arrive.
 */
export function useProducts(q: string, locale: string) {
  return useInfiniteQuery({
    queryKey: ["products", q, locale],
    queryFn: ({ pageParam, signal }) =>
      api<ProductSearchResult>(
        `/products?q=${encodeURIComponent(q)}&locale=${locale}&page=${pageParam}&pageSize=${PAGE_SIZE}`,
        { signal }
      ),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (pages.length * PAGE_SIZE < last.total ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
  })
}
