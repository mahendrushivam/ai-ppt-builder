import type { PublicUser } from "@/features/auth/utils/credentials";
import { testEmail } from "@/testing/emails";

/** The signed-in user that route tests run as (see `vi.mock("@/services/auth/guard", …)` in those tests). */
export const TEST_USER: PublicUser = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Test User",
  email: testEmail("test", "example.com"),
};
