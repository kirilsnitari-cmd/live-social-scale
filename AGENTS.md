<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Copilot proposal-local recurrence drafts and expanded cards use stable proposal keys, never list positions; series expansion and removal must preserve neighbouring drafts. Keep series utilities browser-safe in `src/lib/assistant-series.ts` so regression tests can run without server imports.

- Keep the complete city/community map orchestration in LiveMap and layer rules browser-safe in `src/lib/map-layers.ts`; add court markers to the places pool instead of replacing social/event sources.
