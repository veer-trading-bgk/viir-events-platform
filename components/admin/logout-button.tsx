"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/admin-client/api-client";

export function LogoutButton() {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await apiClient.post("/api/auth/logout");
    } finally {
      router.push("/admin/login");
      router.refresh();
    }
  }

  return (
    <Button variant="outline" size="sm" className="w-full" onClick={handleLogout} disabled={isLoggingOut}>
      {isLoggingOut ? "Signing out…" : "Log out"}
    </Button>
  );
}
