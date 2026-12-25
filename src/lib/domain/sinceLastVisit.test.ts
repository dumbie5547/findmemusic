import { describe, expect, it } from "vitest";
import { sinceLastVisit } from "./sinceLastVisit";

const t = (h: number) => new Date(Date.UTC(2026, 11, 20, h));
const drops = [
  { id: "mine", title: "Lahai", fromId: "me", from: "Me", createdAt: t(1) },
  { id: "old", title: "Old", fromId: "jo", from: "Jo", createdAt: t(2) },
  { id: "new1", title: "New", fromId: "jo", from: "Jo", createdAt: t(6) },
  { id: "new2", title: "Newer", fromId: "kit", from: "Kit", createdAt: t(7) },
];

describe("sinceLastVisit", () => {
  it("counts new drops from friends and gathers love on yours", () => {
    const r = sinceLastVisit({
      me: "me",
      since: t(5),
      drops,
      feedback: [
        { dropId: "mine", userId: "jo", user: "Jo", reaction: "loved", hasComment: true, createdAt: t(6) },
        { dropId: "mine", userId: "kit", user: "Kit", reaction: "not_for_me", hasComment: false, createdAt: t(6) },
        { dropId: "mine", userId: "rob", user: "Robin", reaction: "liked", hasComment: false, createdAt: t(4) }, // before
        { dropId: "old", userId: "kit", user: "Kit", reaction: "loved", hasComment: false, createdAt: t(6) }, // not mine
      ],
    });
    expect(r).toEqual({
      newDrops: 2,
      newFrom: ["Jo", "Kit"],
      onYours: [{ dropId: "mine", title: "Lahai", loved: ["Jo"], liked: [], commented: ["Jo"] }],
    });
  });
  it("says nothing when nothing happened, including a lone not-for-me", () => {
    expect(
      sinceLastVisit({
        me: "me",
        since: t(8),
        drops,
        feedback: [{ dropId: "mine", userId: "kit", user: "Kit", reaction: "not_for_me", hasComment: false, createdAt: t(9) }],
      }),
    ).toBeNull();
  });
});
