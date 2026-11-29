// Friendly competition: the friends leaderboard, everyone's points day by day, and your own tree,
// which grows as you earn points. Kept off the Progress page so progress stays about learning.
import DailyPointsChart from "@/components/leaderboards/DailyPointsChart";
import GrowingTree from "@/components/leaderboards/GrowingTree";
import FriendsLeaderboard from "@/components/progress/FriendsLeaderboard";

/** Browser tab title. */
export const metadata = { title: "Leaderboards | Clueless" };

/** Leaderboard first, then the daily chart, then the tree. */
export default function LeaderboardsPage() {
  return (
    <main className="page max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Leaderboards</h1>
        <p className="mt-2 max-w-[60ch] text-zinc-600">
          See how you and your friends are doing. Your best explanation of each idea earns up to 100 points.
        </p>
      </div>
      <FriendsLeaderboard />
      <DailyPointsChart />
      <GrowingTree />
    </main>
  );
}
