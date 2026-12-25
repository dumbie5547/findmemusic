import { redirect } from "next/navigation";
import { currentMember } from "@/lib/member";
import { demoMode } from "@/lib/spotify/transport";
import { storyFor } from "@/lib/story";
import { AppHeader } from "../AppHeader";
import { demoHistoryAction } from "../demoActions";
import { StorySlides } from "./StorySlides";

export const dynamic = "force-dynamic";

export default async function StoryPage({ searchParams }: { searchParams: Promise<{ year?: string; anyway?: string }> }) {
  const member = await currentMember();
  if (!member) redirect("/");
  const { year: y, anyway } = await searchParams;
  const year = Number(y) >= 2020 && Number(y) <= 2100 ? Number(y) : new Date().getUTCFullYear();
  const story = await storyFor(member.group.id, year);

  // The demo starts with only this week's drops, so offer a made-up year first.
  const thin = story.totals.drops < 3 || (demoMode() && story.totals.drops < 10 && !anyway);
  if (thin) {
    return (
      <main>
        <AppHeader title={member.group.name} current="/story" />
        <h2>The Story</h2>
        <p>
          Your year in music: why you shared, who introduced whom to what, and the drop that stuck. It fills in as the group
          shares, and is best looked at in December.
        </p>
        <p className="muted">
          So far this year: {story.totals.drops} drops.{" "}
          {story.totals.drops >= 3 ? <a href={`/story?year=${year}&anyway=1`}>See the story so far</a> : "It needs a few more to tell a story."}
        </p>
        {demoMode() && (
          <section className="card demo">
            <strong>Demo mode.</strong> See what a full year looks like with made-up history for the demo friends.
            <form action={demoHistoryAction} style={{ marginTop: 8 }}>
              <button type="submit">Fill in a year of made-up history</button>
            </form>
          </section>
        )}
      </main>
    );
  }
  return <StorySlides story={story} groupName={member.group.name} year={year} />;
}
