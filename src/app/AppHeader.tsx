import Link from "next/link";

const TABS = [
  { href: "/", label: "Crate" },
  { href: "/hotlist", label: "Hotlist" },
  { href: "/mix", label: "Mix" },
  { href: "/festivals", label: "Festivals" },
  { href: "/story", label: "Story" },
  { href: "/you", label: "You" },
] as const;

export function AppHeader({ title, current }: { title: string; current: (typeof TABS)[number]["href"] }) {
  return (
    <>
      <header>
        <h1>{title}</h1>
        <form action="/api/auth/logout" method="post">
          <button className="quiet" type="submit">
            Sign out
          </button>
        </form>
      </header>
      <nav className="tabs">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t.href === current ? "page" : undefined}>
            {t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
