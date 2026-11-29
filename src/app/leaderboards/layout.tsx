// Keeps the Leaderboards page in the original "marked answer script" look while the rest of the
// app uses the forest theme. globals.css restores the old tokens inside [data-theme="classic"].
// It sits in a layout so the page and its components stay exactly as they were.

/** Wraps the Leaderboards page in the classic theme; display: contents leaves its layout alone. */
export default function LeaderboardsLayout({ children }: LayoutProps<"/leaderboards">) {
  return (
    <div data-theme="classic" className="contents">
      {children}
    </div>
  );
}
