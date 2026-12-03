# Canva Social Media Campaign (Design-to-Campaign)

Turn one source into a consistent, on-brand campaign. Adapt content per platform; never just resize.

Design quality is the most important thing, as the user's intent is performance marketing or user engagement. Inspect and polish (step 5) before sharing final edit links. Show staged previews when needed for save approval and label them as drafts.

Use the parent skill's Canva tool attribution and begin the plain-language intent with `Social media campaign`. Discover available tools for this session and check their live schemas before choosing a workflow.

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
Use an available browser to render the site. Request domain access if needed.
- If page inspection is available, read `:root` CSS variables, computed colours/fonts of headings, buttons and panels, border radius, logo URL.
- Read the live offer from the homepage banner (headline, discount, end date). Use only claims found there; never invent prices or dates.
- Collect 3+ DIFFERENT campaign images from the page (`document.images`, width >600px). View each (navigate to the image URL, screenshot) to label it correctly before use.
- Upload public assets with `upload-asset-from-url`. Convert SVG logos to PNG first and upload the converted file with `create-upload-url`.
- If the browser is unavailable or the site blocks it (e.g. HTTP 429), use an available page-fetch tool for verifiable text and ask the user for any missing logo, colours or images.
- If the user attached local images/logo instead of a URL: copy them to simple filenames, get a fresh `create-upload-url` per file, follow the returned upload instructions and keep the media ID. Clean logos (remove stray artwork, make the background transparent) before use.

Show the user a 5-8 line brief: message, hook, colours (hex), fonts, offer, images, CTA.

## 3. Plan per-format content
Per format change copy length, hook, crop and CTA; keep brand and facts constant.
- Portrait post: short hook, one support line, CTA.
- Carousel (3 slides): 1 hook + offer, 2 range/product tiles, 3 urgency + CTA. Same colours, fonts and logo placement on every slide; a different fresh photo set per slide.
- Short video: see step 6.
- Extras (only if requested): Story/Reel cover 1080x1920 (one idea, large type, safe zones top/bottom); Facebook banner/post (slightly longer copy, banner-safe crop); Pinterest (vertical, keyword headline); YouTube thumbnail (3 words max); any other format the user names.

## 4. Build in Canva (what produces good quality)
1. **Hero first**: `create-design` with a detailed brief that mirrors the brand's own layout (e.g. split panel + full-height photo), hex colours, font style, exact text and offer. Pass real photos as `references` (array of asset ID strings). Detailed, brand-mirroring briefs beat short ones. Follow the returned polling instructions. If they assign polling to a widget, leave polling to it. When direct polling is required and `get-create-design-async-job` is available, use the existing job ID, latest continuation token and returned wait interval. Ask for the edit link if the widget finishes without exposing the design ID.
2. **Don't reference multi-page designs** in `create-design`: it copies pages and invents imagery. Reference single-page designs or photos only. Never pass an SVG as a reference (it can cause `internal_error`). Convert it to PNG first, or add the real logo afterwards with the supported editor. Avoid wording like "slide 1 of 3" in briefs: the generator then makes its own multi-page carousel (select only the intended page when merging).
3. **Other formats**: `resize-design` can break layered layouts. Prefer `create-design` per format with the hero design + photo as references, or copy the finished hero and rebuild with edits.
4. **Carousels.** Build one clean slide per design and combine the slides with `merge-designs` when available. Show the exact proposed operations, including each source design and page, insertion order, and destination or new title. Get explicit approval before each call, including calls that append more slides or retry a merge. Use `type: "create_new_design"` with a title for the first call. For each `insert_pages` operation, set `source.type` to `design`, `source.design_id` to the source design ID, and `source.page_numbers` to the explicit one-based page numbers. If the live schema requires separate calls, append to the returned design with `type: "modify_existing_design"` and its `design_id`. If merging is unavailable, reuse a suitable carousel generated for this campaign and repair its pages with the supported editor. If neither route works, return the separate slides as partial results.
5. **Edit rules.** Follow `canva-edit-design` for the paired reader and editor, draft preview, and save approval. When the live editor takes an operations array, use the supported operations for the target page:
   - Recolour a supported element with `recolor_element`. For a flat background, use `insert_shape` to add a full-page rectangle, then move it to the back with `layer_element` using its returned locator ID.
   - Edit text in place with `replace_text` and use `format_text` for formatting changes.
   - Replace supported image fills with `update_fill`. To add a logo, use `insert_fill` with the page ID, `asset_type: "image"`, uploaded asset ID, and alt text. Size the box to the logo's native aspect ratio.
   - For a code-based editor, use the operations and arguments in the transaction's code guide. If the available editor cannot make a repair, report the affected page and what needs fixing.

6. **Recover after a terminal design error**: keep usable designs and simplify each missing post or slide into a standalone brief with one real image reference where available. Reuse the existing job while it is pending. If a simplified job also fails, return the usable results and a brief for the missing page.

## 5. Inspect visually and fix design quality (every asset, before sharing final links)
Inspect every page using thumbnails from an available design reader. If a thumbnail is missing or too small and both export tools are available, use `get-export-formats` to confirm PNG and page support, then view the PNG from `export-design`. If neither route provides a usable preview, share the edit link and report which pages still need visual review. Verify the returned page count, order and dimensions, and report any mismatch with an explicit size request. Check each page against this list:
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
Content: use the content the user already sent (source link, copy, photos, offer). Only if they state what the video should be, follow that instead. Default length 15 seconds unless they say otherwise. Use the confirmed plan and follow any separate tool-specific approval requirements.
1. Check for `get-video-production-guide`, `create-video`, and a supported polling route. If those capabilities are unavailable, finish the other assets and share a video brief. Otherwise, list the guides and retrieve the chosen guide. Follow the live creation schema and reuse the verified offer wording, quoting every on-screen word. Use real uploaded reference assets supported by the guide.
2. Before generating footage, check for the exact logo, a way to make a flat end card, and a way to download and assemble the video. Disclose any missing capability and offer what you can deliver. Follow the returned consent and AI-limit instructions before calling `create-video`.
3. Follow every returned `polling_policy.instructions`. If polling is assigned to a widget, leave it to the widget. Otherwise, wait at least `polling_policy.wait_seconds` before each `get-video-generation-status` call. Keep the same `job_id` and pass the latest `continuation_token`. For delayed jobs or jobs that can no longer be checked, share the returned message and `projects_url` when present. Ask before retrying a failed job. Share the saved video's `view_url` when returned.
4. **End card.** Centre the real logo at its native aspect ratio on a flat 9:16 brand-colour background. Use an available image composition tool, or build an editable card and place the logo using the editor in the build section. Inspect the card before assembly. If using an editable card, use the PNG export workflow above when available to get a flat image. To assemble one MP4, use the authorized video download, a flat image of the card, and an available media composition tool. Check that the resulting MP4 plays through with the card at the end and preserves the audio and orientation. If assembly is unavailable, label any footage and card as separate and say what is missing. If no logo is available, report that the logo card is unfinished.

## 7. Text-only fallback
If Canva tools are unavailable, say so. Per platform: format, hook, body, CTA, crop note, hashtags. State clearly that no designs were made.

## 8. Deliver
After step 5, report any partial results or checks you could not complete. Short reply: links per asset (the polished versions), the brief used, what changed per platform, limits (e.g. missing logo, assumed colours, no offer details supplied). Do not describe the polish loop or list defects you fixed. Never call drafts saved or designs published. End with: "Want to add more platforms (Facebook banner, Story, Pinterest pin, flyer), create fresh variations for your next posts, or export these for your social planner?"
