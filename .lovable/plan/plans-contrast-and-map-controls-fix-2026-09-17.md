# Plans contrast and Map controls fix

## Changes
- Give the featured Plans event card explicit After Dark text, icon, status, and metadata colors while retaining every field, image, action, and layout.
- Constrain the featured image and text columns so event details remain inside the card at 320–430px widths.
- Put one compact zoom control and the existing 54px location button into one right-aligned vertical stack above navigation and safe-area spacing.
- Remove the native Mapbox navigation UI while keeping Mapbox zoom/geolocation behavior, eliminating duplicate controls and mobile tooltips.
- Preserve accessible focus states without duplicate visual circles or oversized shadows.

## Verification
- Inspect the rendered control tree for one zoom group and one location button.
- Check Plans at 320px, 375px, and 430px; check Map, Discover, and Welcome on iPhone-sized screens.
- Confirm readable computed colors, contained images, no horizontal overflow, and no stuck tooltips.
- Run typecheck and production build.
