# LiveSocial social sharing preview

## Goal
Create one clean 1200×630 sharing image that stays legible in Telegram and WhatsApp previews, then use it consistently for the main site, public communities, and public events.

## Changes
- Build a new After Dark image on deep indigo with the existing gradient pin unchanged, a restrained glowing city/map texture, and a few large activity points.
- Set a simple reading order: LiveSocial brand, “Live life. Together.”, then “People, events and communities nearby.”
- Keep all important content within a mobile-preview-safe central area and remove dense labels and small text.
- Replace the versioned universal sharing asset and update its absolute URL, image description, and all event/community fallback references.
- Keep page titles, descriptions, routes, authentication, and application behavior unchanged.

## Verification
- Confirm the final file is exactly 1200×630 and inspect it at full size and a small preview size.
- Confirm root, public event, and public community metadata resolve to the new absolute image URL with Open Graph and Twitter large-card tags.
- Confirm event structured data and dynamic-card fallbacks also reference the new image.
