/**
 * ONE community destination.
 *
 * Every surface (Profile, My Communities, Discover, the map browse sheet) used
 * to re-implement "slug ? /c/<slug> : /community/<id>". Canonical URLs are
 * unchanged — they are just decided in a single place now.
 */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

export type LinkableCommunity = { id: string; slug?: string | null };

export function CommunityLink({
  community,
  className,
  children,
  ...rest
}: {
  community: LinkableCommunity;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  return community.slug ? (
    <Link to="/c/$slug" params={{ slug: community.slug }} className={className} {...rest}>
      {children}
    </Link>
  ) : (
    <Link
      to="/community/$communityId"
      params={{ communityId: community.id }}
      className={className}
      {...rest}
    >
      {children}
    </Link>
  );
}
