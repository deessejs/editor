"use client"

import { useRouter } from "next/navigation"
import Link from "next/link"
import { UserRound } from "lucide-react"
import { client } from "@/lib/deesse-client"
import { Avatar, AvatarFallback } from "@workspace/ui/components/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

export function AccountMenu() {
  const router = useRouter()
  async function signOut() {
    await client.auth.signOut()
    router.replace("/")
    router.refresh()
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Account menu" asChild>
        <button className="rounded-full outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring">
          <Avatar>
            <AvatarFallback>
              <UserRound aria-hidden="true" className="h-4 w-4" />
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href="/home">Home</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
