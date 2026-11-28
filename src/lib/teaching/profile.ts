import { z } from "zod";
import { accountPool } from "@/lib/auth/account";

export const profileSchema = z.object({
  name: z.string().trim().min(1).max(80),
  interests: z
    .array(z.enum(["football", "music", "gaming", "cooking", "art", "science"]))
    .min(1)
    .max(6),
  style: z.enum(["short", "step-by-step", "examples"]),
});
export async function loadProfile(id: string) {
  const result = await accountPool().query("SELECT profile FROM learner_preferences WHERE account_id=$1", [id]);
  return result.rows[0] ? profileSchema.parse(result.rows[0].profile) : null;
}
