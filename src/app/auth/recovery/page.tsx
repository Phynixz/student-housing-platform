import { redirect } from "next/navigation";

export default function PasswordRecoveryAliasPage() {
  redirect("/auth/forgot-password");
}
