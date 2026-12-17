"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"

export async function signIn(_: unknown, formData: FormData) {
  const supabase = await createClient()
  const email = String(formData.get("email") ?? "").trim()
  const password = String(formData.get("password") ?? "")
  const next = String(formData.get("next") ?? "/dashboard")
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return { error: error.message === "Invalid login credentials" ? "That email and password don't match." : error.message }
  redirect(next.startsWith("/") ? next : "/dashboard")
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect("/login")
}

export async function sendPasswordReset(_: unknown, formData: FormData) {
  const supabase = await createClient()
  const email = String(formData.get("email") ?? "").trim()
  const origin = String(formData.get("origin") ?? "")
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/auth/update-password` })
  if (error) return { error: error.message, sent: false }
  return { error: null, sent: true }
}

export async function updatePassword(_: unknown, formData: FormData) {
  const supabase = await createClient()
  const password = String(formData.get("password") ?? "")
  if (password.length < 8) return { error: "Use at least 8 characters" }
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { error: error.message }
  redirect("/dashboard")
}
