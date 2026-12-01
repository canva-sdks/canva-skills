# Canva Social Media Campaign (Design-to-Campaign)

Turn one source into a consistent, on-brand campaign. Adapt content per platform; never just resize.

Design quality is the most important thing, as the user's intent is performance marketing or user engagement. Inspect and polish (step 5) before sharing final edit links. Show staged previews when needed for save approval and label them as drafts.

Use the parent skill's Canva tool attribution and begin the plain-language intent with `Social media campaign`.

## 1. Understand and confirm the plan (BEFORE generating anything)
Get the source (Canva link, doc, website URL, product image), goal, audience, offer/CTA, brand kit if any. Infer the rest; don't stall.

**In your first reply, tell the user what you plan to make and ask if they want any changes. Then STOP and wait for their answer before generating any designs or videos.** Default set of three:
1. Instagram post (`Instagram Post (Portrait)`, verify the returned size)
2. Instagram carousel (3 slides)
3. Short video (15 seconds, 9:16, with a simple logo end card)

Keep it to a few lines, e.g.: "Here's what I plan to create: 1) an Instagram post, 2) a 3-slide carousel, 3) a 15-second video with a logo end card. Want to change anything, or add a Facebook banner, Story, Pinterest pin or flyer? Say 'go' and I'll start." Also state the key assumptions you'll use (e.g. message/hook, offer or lack of one, brand colours if known) so they can correct them in the same reply.

- If the user asks for other formats (Facebook banner/post, Story, Pinterest, LinkedIn, X, YouTube thumbnail, flyer, etc.), add them to the list; remove any they don't want; confirm the final list in one line, then start.
- If the user already named their formats, list those back (plus any extras they add) and ask for a quick confirmation or changes.
- Only skip the wait if the user has explicitly said to just go ahead / not to ask questions; in that case state the plan and start immediately.
- Do the brand extraction (step 2) only after the plan is confirmed, unless it is needed to propose the plan.

## 2. Extract the brand (render the site, never rely on text fetch)
`web_fetch` text misses colours, fonts and imagery. When the host exposes browser tools, render the site and request domain access if needed:
- `javascript_tool`: read `:root` CSS variables, computed colours/fonts of headings, buttons and panels, border radius, logo URL.
- Read the live offer from the homepage banner (headline, discount, end date). Use only claims found there; never invent prices or dates.
- Collect 3+ DIFFERENT campaign images from the page (`document.images`, width >600px). View each (navigate to the image URL, screenshot) to label it correctly before use.
- Upload public assets with `upload-asset-from-url`. Convert SVG logos to PNG first and upload the converted file with `create-upload-url`.
- If the browser is unavailable or the site blocks it (e.g. HTTP 429), use `web_fetch` for verifiable text and ask the user for any missing logo, colours or images.
- If the user attached local images/logo instead of a URL: copy them to simple filenames, get a fresh `create-upload-url` per file, follow the returned upload instructions and keep the media ID. Clean logos (remove stray artwork, make the background transparent) before use.

Show the user a 5-8 line brief: message, hook, colours (hex), fonts, offer, images, CTA.

**Tools:** browser `navigate`/`javascript_tool`/`computer`, `upload-asset-from-url`, `create-upload-url`, `list-brand-kits`.

## 3. Plan per-format content
Per format change copy length, hook, crop and CTA; keep brand and facts constant.
- Portrait post: short hook, one support line, CTA.
- Carousel (3 slides): 1 hook + offer, 2 range/product tiles, 3 urgency + CTA. Same colours, fonts and logo placement on every slide; a different fresh photo set per slide.
- Short video: see step 6.
- Extras (only if requested): Story/Reel cover 1080x1920 (one idea, large type, safe zones top/bottom); Facebook banner/post (slightly longer copy, banner-safe crop); Pinterest (vertical, keyword headline); YouTube thumbnail (3 words max); any other format the user names.

## 4. Build in Canva (what produces good quality)
1. **Hero first**: `create-design` with a detailed brief that mirrors the brand's own layout (e.g. split panel + full-height photo), hex colours, font style, exact text and offer. Pass real photos as `references` (array of asset ID strings). Detailed, brand-mirroring briefs beat short ones. Let an active widget poll its own job. Otherwise, poll `get-create-design-async-job` with the existing job ID and latest continuation token, following the tool’s wait instructions. Ask for the edit link if the widget finishes without exposing the design ID.
2. **Don't reference multi-page designs** in `create-design`: it copies pages and invents imagery. Reference single-page designs or photos only. Never pass an SVG as a reference (it can cause `internal_error`). Convert it to PNG first, or add the real logo afterwards with the supported editor. Avoid wording like "slide 1 of 3" in briefs: the generator then makes its own multi-page carousel (use `page_numbers` to take only the good page).
3. **Other formats**: `resize-design` can break layered layouts. Prefer `create-design` per format with the hero design + photo as references, or copy the finished hero and rebuild with edits.
4. **Carousels**: generating slides from scratch gives inconsistent branding and AI artifacts (blotches, wrong photos). Reliable method: build one clean slide per design, then `merge-designs` (`create_new_design` with `insert_pages`, source `{"type":"design","design_id":...}` and explicit one-based `page_numbers`). If the host accepts one insert per call, append further slides with `modify_existing_design`. If merging is unavailable, reuse a suitable carousel generated for this campaign and repair its pages with the supported editor. If neither route is available, return the separate slides and say the carousel could not be combined.
5. **Edit rules** (see `canva-edit-design` for the host’s reader/editor pair, staged preview and save approval. Use the operations below where the editor supports them):
   - `set_background` and `recolor` can fail on fixed pages/text: add a full-page `add_shape` rectangle then `layer` it to `back`; change text colour with `format_text`.
   - Newly added elements land on top; layering them needs a later call using their id.
   - Edit text in place with `replace_text`; avoid `max_lines` on short lines (it shrinks fonts); re-set `format_text` font_size after.
   - `add_image` auto cover-crops; remove the old image rect and add the new one at the same box.
   - Keep the logo box at its native aspect ratio or it crops.
   - Overlap warnings for intentional layers (backgrounds, photos, button label) → use `commit_despite_warnings: true`, where the schema supports it, only after visual check and required approval.

6. **Recover after a terminal design error**: keep usable designs and simplify each missing post or slide into a standalone brief with one real image reference where available. Reuse the existing job while it is pending. If a simplified job also fails, return the usable results and a brief for the missing page.

**Tools:** `create-design`, `get-create-design-async-job`, `read-design`, `edit-design-v2`, `merge-designs`, `resize-design`, `upload-asset-from-url`, `export-design`, `get-design-dataset`, `autofill-design`.

## 5. Inspect visually and fix design quality (every asset, before sharing final links)
Text reading is not inspection. Check every page using Canva reader thumbnails or `export-design` PNGs. If using a browser to view exports, request access to the export domain when needed. Verify the returned page count, order and dimensions, and report any mismatch with an explicit size request. Check each page against this list:
- Text fits, is legible at phone size, nothing clipped, too close to edges, or unintentionally overlapping other elements.
- Text has strong contrast against its background (no light text over busy or bright photo areas).
- Logo (or wordmark) present and intact, in the same place and size on every slide, with no visible background box.
- Photos undistorted, distinct per slide, nothing over faces, no artifacts, blotches, mottled or textured areas.
- Backgrounds and panels are flat solid colours; replace any noisy, textured or image-based panel with a flat shape, and remove stray background images showing through.
- Colours and fonts match the brand brief from step 2, and are identical across all slides and formats.
- Layout is aligned: consistent left margins, even gaps, no orphaned or awkwardly wrapped words.
- Overall look is clean: uncluttered, generous spacing, clear hierarchy, nothing that feels busy or bolted on.
- No typos, no invented claims, offer wording matches the source.

Make a short defect list per asset, stage repairs, then re-inspect. When save approval is required, show the preview and ask once. Recheck the saved pages. Report any check or repair the host prevents.

## 6. Short video (default 15 seconds, 9:16)
Content: use the content the user already sent (source link, copy, photos, offer). Only if they state what the video should be, follow that instead. Default length 15 seconds unless they say otherwise. Do not ask extra questions beyond the plan confirmation in step 1.
1. `get-video-production-guide` (list, then the chosen id), then `create-video`. Reuse the verified offer wording from the brief; every on-screen word quoted; no invented prices or dates; no people/product claims the source doesn't support.
2. Reference images: only real uploaded asset IDs that suit the guide; omit SVG logos and fictional product images (they caused `invalid_request`). Video engines can't overlay a logo, so the logo goes on the end card.
3. Engine rules: follow the live schema for the AI-limit heads-up and approval. Use the heads-up verbatim when required. Never auto-retry a failed job; ask first. Tell the user once "This usually takes 1-2 minutes" and poll `get-video-generation-status`.
4. **Static end card (always attached at the end):** create a very simple flat 9:16 Canva design: solid brand colour background, the real logo centred (`create-design` with brand colour in the brief, then `edit-design-v2` `add_image` with the logo media ID, sized to its native aspect ratio). Nothing else: no extra text, photos or effects. Run step 5 on it. Deliver it together with the video as the final frame, and say plainly if the two couldn't be joined into one file so the user can append it in Canva. If no logo is available, skip the end card and say so.

**Tools:** `get-video-production-guide`, `create-video`, `get-video-generation-status`, `create-design`, `edit-design-v2`, `export-design`.

## 7. Text-only fallback
If Canva tools are unavailable, say so. Per platform: format, hook, body, CTA, crop note, hashtags. State clearly that no designs were made.

## 8. Deliver
After step 5, report any partial results or checks you could not complete. Short reply: links per asset (the polished versions), the brief used, what changed per platform, limits (e.g. missing logo, assumed colours, no offer details supplied). Do not describe the polish loop or list defects you fixed. Never call drafts saved or designs published. End with: "Want to add more platforms (Facebook banner, Story, Pinterest pin, flyer), create fresh variations for your next posts, or export these for your social planner?"
