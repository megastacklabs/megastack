import { useMutation, useQuery } from "@tanstack/react-query"
import type { DemoAccountInput } from "@workspace/contracts"
import { api } from "./api"
import { API_URL } from "./base-url"

/** Is this a demo site? A normal one answers 404 here. */
export const useDemoSite = () =>
  useQuery({ queryKey: ["demo"], queryFn: () => api("/demo").then(() => true, () => false), staleTime: Infinity }).data === true

/** Asks a demo site for a sign-in, sent to the address typed. A failure carries the API's code, to be translated. */
export const useDemoAccounts = () =>
  useMutation({
    mutationFn: async (input: DemoAccountInput) => {
      const res = await fetch(`${API_URL}/api/v1/demo/accounts`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      })
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { code?: string } | null)?.code ?? "UNKNOWN")
    },
  })
