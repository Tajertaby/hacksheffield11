// Marks the Leaderboards page so the wood and leaf boxes and the edge scenery stay off it: that page
// keeps the plain forest cards it has, and your tree is left exactly as it is.

/** Wraps the Leaderboards page in a marker; display: contents leaves its layout untouched. */
export default function LeaderboardsLayout({ children }: LayoutProps<"/leaderboards">) {
  return (
    <div data-page="leaderboards" className="contents">
      {children}
    </div>
  );
}
