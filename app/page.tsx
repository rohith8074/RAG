import { redirect } from "next/navigation";

export default function IndexPage() {
  // Direct redirection to dashboard (login bypass)
  redirect("/dashboard");
}
