import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Account Access",
  description: "Sign in, create a free student account, or reset your password on PSAC Learning Hub.",
  robots: {
    index: false,
    follow: false,
  },
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children
}
