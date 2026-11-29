// A friend's profile, opened from their name on the Leaderboards page.

import { Suspense } from "react";
import FriendProfile from "@/components/friends/FriendProfile";

/** Browser tab title. */
export const metadata = { title: "Friend · Clueless" };

async function Profile({ params }: { params: PageProps<"/friends/[username]">["params"] }) {
  const { username } = await params;
  return <FriendProfile key={username} username={decodeURIComponent(username)} />;
}

/** Reads the username inside Suspense (needed for prerendering) and hands over to the profile. */
export default function FriendPage({ params }: PageProps<"/friends/[username]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-zinc-500">Loading profile…</p>}>
      <Profile params={params} />
    </Suspense>
  );
}
