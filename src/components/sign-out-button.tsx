"use client";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({ className, label = "Abmelden" }: { className?: string; label?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await authClient.signOut();
        window.location.href = "/login";
      }}
    >
      {label}
    </button>
  );
}
