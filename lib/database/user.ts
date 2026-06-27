/**
 * Retrieves the static default Sandbox Admin User.
 * This completely bypasses PostgreSQL database calls.
 */
export async function getOrCreateDefaultUser() {
  return {
    id: "00000000-0000-0000-0000-000000000000",
    name: "Sandbox Admin",
    email: "sandbox@example.com",
    role: "ADMIN",
  };
}

export type User = Awaited<ReturnType<typeof getOrCreateDefaultUser>>;
