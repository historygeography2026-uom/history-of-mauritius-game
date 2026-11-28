"use client"

import { SessionProvider, signOut, useSession } from "next-auth/react"
import { useEffect, type ReactNode } from "react"

/** Signs the user out as soon as the admin disables their account. */
function AccountStatusGuard() {
  const { data: session } = useSession()
  useEffect(() => {
    if (session?.user?.disabled) {
      signOut({ callbackUrl: "/auth/login?error=AccountDisabled" })
    }
  }, [session?.user?.disabled])
  return null
}

export function NextAuthProvider({ children }: { children: ReactNode }) {
  return (
    <SessionProvider refetchInterval={5 * 60} refetchOnWindowFocus>
      <AccountStatusGuard />
      {children}
    </SessionProvider>
  )
}
