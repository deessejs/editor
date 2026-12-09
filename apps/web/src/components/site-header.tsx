import Link from "next/link"
import { AccountMenu } from "@/components/account-menu"
import { ThemeSwitcher } from "@/components/theme-switcher"
import { Button } from "@workspace/ui/components/button"
import { siteName } from "@/lib/site"

type Props = { authenticated: boolean }

export function SiteHeader({ authenticated }: Props) {
  return (
    <header className="border-b bg-background/90">
      <nav
        aria-label="Main navigation"
        className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5"
      >
        <Link className="font-semibold tracking-tight" href="/">
          {siteName}
        </Link>
        <div className="flex items-center gap-2">
          {authenticated ? (
            <AccountMenu />
          ) : (
            <Button asChild variant="ghost">
              <Link href="/login">Sign in</Link>
            </Button>
          )}
          <ThemeSwitcher />
        </div>
      </nav>
    </header>
  )
}
