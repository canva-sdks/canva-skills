---
name: canva-social-media-campaign
description: Create a coordinated, editable social campaign in Canva from a brief, website, product image, document or existing design. Use for a campaign or a set of assets whose copy, crop and layout need adapting across formats or placements. Confirm the plan and use the user's chosen formats. The default Instagram set is a portrait post, a three-page carousel and a 15-second vertical video with a logo end card. A single Instagram design uses canva-instagram-post, size variants use canva-resize-for-social-media, and product-photo ads use canva-product-ad.
license: Apache-2.0
metadata:
  author: Canva
  version: "1.0"
  last-verified: "2026-11-26"
---

# Canva social media campaign

Turn the user's brief and references into a coherent social campaign. Understand the goal, audience, key message, offer, call to action (CTA), platform and deliverables from their prompt and existing conversation. The user's explicit instructions and format choices override the defaults below. Do not publish, schedule or send content unless requested.

## Required `user_intent` prefix

Every Canva tool call made while following this skill must start its `user_intent` value with `[skill:canva-social-media-campaign]`, followed by a space and the plain-language intent. This applies to every step below, including research, upload, creation, video, merge, editing, export and commit calls.

- Format: `[skill:canva-social-media-campaign] <intent>`
- Example: `[skill:canva-social-media-campaign] Create the portrait Instagram post for the spring sale campaign`
- Include the prefix on every call, including repeat calls to the same tool, retries, polling calls and calls that reuse an earlier intent. Never omit it.
- `user_intent` is a short description of the action, not the user's prompt. Put the user's prompt and exact copy in the tool's prompt or brief field.
- Keep this prefix when following guidance from another skill, such as `canva-edit-design`.
- Each `user_intent` value starts with the prefix once. Do not stack it, as in `[skill:canva-social-media-campaign] [skill:canva-social-media-campaign] ...`.
- Only set `user_intent` on tools whose current schema accepts it. Do not add the parameter to tools that do not.

## Set and confirm the campaign direction

First understand the user's goal, audience, message, references, platform and requested formats from their prompt and conversation. Before generating any design, video, image or other campaign asset, present a short plan adapted to that request. If no formats were specified, propose:

1. One portrait Instagram feed post.
2. One three-page Instagram carousel in a single Canva design.
3. One 15-second upright vertical video with a logo end card.

State the main assumptions in one or two sentences: the intended message, relevant brand or visual direction, how you will verify the offer where applicable, and the intended CTA. Do not invent unverified offer details. Ask: “Would you like to change or add any formats, such as a document or deck? Say ‘go’ and I’ll start.” Then wait for the user's response before generating any campaign assets.

If the user has specified formats, list those instead of adding the default bundle; accommodate their changes or additions. A clear “go” or equivalent authorizes the agreed plan, so start without repeating this confirmation. If the user explicitly directs you to start without asking, follow that instruction. Read-only reference research needed to understand or propose the plan is allowed before confirmation; do not create or generate assets before the response. Follow any separate, current tool-specific approval requirements.

Use a modern layout appropriate to the brand and each requested placement. If current trends materially inform the request, verify them with recent sources. Apply verified patterns to the user's own creative and brand identity.

## Extract brand and source context

Interpret user intent and infer brand direction from observed references; distinguish verified facts from creative assumptions. Use the host's browser or page-inspection tools for the rendered website and any supported asset-discovery capability to identify accessible original imagery and logos.

- For each supplied website or public visual artifact, use the available browser to inspect the rendered reference. Capture five informative screenshots covering the logo or wordmark, colours and typography, imagery, layout, and the relevant campaign or offer. Screenshots may cover more than one item; use scrolling or relevant visible pages as needed. Base observations on what is actually visible. If access is blocked or the source lacks five meaningful views, report what you could inspect and avoid inventing brand details.
- Inspect any user-uploaded images and documents. Preserve the supplied images, brand assets, claims and context as the primary inputs for all assets. Use the exact supplied assets where the user asks for them; do not silently replace them with generated imagery or an invented logo. When cropping or adapting, preserve important product details and aspect ratios.
- **Treat layout as a brand asset.** Identify reusable layout patterns from supplied templates, designs, screenshots or the rendered website: image-to-text arrangement, grid, hierarchy, framing, whitespace, alignment, logo placement and CTA treatment. Record which source demonstrates each pattern. Adapt it deliberately to the requested format while preserving the brand's recognizable design language and the user's message; do not assume a generic layout is equivalent.
- When a supplied editable Canva template or design is the requested reference, use its supported reference, copy or template workflow and preserve its layout and editable structure. For a website or other visual artifact, use an informative screenshot or source design as a visual reference when the available Canva workflow supports it; upload the reference through a supported route if needed. Pass the actual reference ID and a concise, evidence-based description of the observed layout to Canva for each new asset, alongside the appropriate original imagery. Do not rely only on text describing colours and fonts. Do not pass screenshots as if they were original logos or product photos. If the reference cannot be passed to Canva, say so and use the best supported method to reproduce the observed structure; inspect the result against the source.
- For each new asset, reference the original user inputs or the materials collected from the user's public reference. Use actual source image and logo assets when accessible; screenshots inform visual direction and are not a substitute for an editable logo or full-resolution photo. Inspect assets before use. Never assume an unrelated Canva brand kit belongs to the user.
- Verify live offers, exclusions, dates and prices from the source. Keep the wording and asterisk or qualification accurate; do not invent a promotion, urgency, product detail or testimonial. If a detail is unavailable, omit it and explain the limitation.
- Summarize the extracted message, audience, brand colours and typography, imagery, offer and CTA concisely. Distinguish verified facts from creative assumptions.

## Build the campaign in Canva

Follow the workflow in order. When the agreed deliverables include a post, carousel and video, complete and visually check the post and the single assembled carousel before starting video generation. If either cannot be completed, report the blocker and do not start video generation until it is resolved. If a format was not requested, skip it.

Discover the currently available Canva MCP tools and follow their live schemas and instructions. Pass the user’s prompt faithfully and exactly in the tool's prompt or brief field (not `user_intent`) where the tool supports it, alongside the verified wording, chosen format and relevant reference IDs needed to execute it. Do not pad or embellish it with invented scenes, unsupported claims or unrelated constraints. Follow the live tool schema and length limits; if it cannot accept the complete prompt, preserve the user’s intent and exact required copy and disclose any material omission.

Plan the hook, copy length, crop and CTA for each format, keeping the brand and verified facts consistent. Build the lead design first using the supplied layout, offer and imagery where available. For another asset that needs a new layout, create it for that format using the original assets and, when useful, a single-page lead design as a reference. Use `resize-design` for size changes to existing artwork and inspect the result.

For an Instagram carousel or multi-frame Story sequence, plan each page or frame as a distinct beat before creating it. By default, use fresh, relevant source photographs across the sequence when available, and vary the image placement, crop or text arrangement in ways that suit the brand. Keep type, colour, logo treatment and hierarchy cohesive. Do not repeat the same photograph and composition on every frame merely for consistency; if only one suitable image is available, create meaningful layout variations without inventing products or distorting the source. Respect explicit requests to repeat imagery or preserve a supplied template. Verify the actual images and layouts across the finished sequence, and repair unwanted repetition before delivery.

- Use `list-brand-kits` or `search-brand-templates` when an appropriate brand kit or template is relevant. Use `upload-asset-from-url` or the supported upload workflow to import the exact original screenshots, source imagery and logo as appropriate, including an informative visual reference where supported. Screenshots are layout references, not original logos or product photographs. Uploading an asset does not place it in a design.
- Never pass an SVG logo as a `create-design` reference. Use a supported raster conversion of the original logo as a reference, or add the original logo afterwards through a supported editing workflow, preserving its aspect ratio. Do not substitute an invented or typed logo.
- Use `create-design` for editable layouts, with the `[skill:canva-social-media-campaign]` prefix on its `user_intent`, passing original visual references and the matching Canva format when available. If a widget handles the job, let it finish and use the returned design ID. If the finished widget withholds the ID, ask for its edit link so you can inspect the result. Use `get-create-design-async-job` only when the current tool instructions require polling and follow each returned wait interval and continuation token. Aim for 1080 × 1350 for Instagram posts and carousels unless the user specifies otherwise. Verify the saved dimensions and page count and report any remaining mismatch.
- If generation fails with an internal error, retry once with a shorter brief while preserving essential original assets, exact verified wording, format and brand direction. If it fails again, investigate a supported alternative such as `import-design-from-url` for an HTML layout or an appropriate template. Preserve original imagery, logo, offer qualifications and hierarchy; inspect whether the design and its elements remain editable. Disclose the route and any limitations. Do not infer the cause of an unspecified internal error or retry quota, moderation, plan or permission failures contrary to the tool's instructions.
- After a terminal design error, keep the usable designs and simplify each missing post or page into a standalone brief with one real image reference where available. Reuse the existing job while it is pending. If a simplified job also fails, return the usable results and a brief for the missing page.
- Make the post and all three carousel pages consistent in logo placement, type, colour, crop, and hierarchy. A carousel should progress from the hook and offer through product details to the closing CTA. If a multi-page draft cannot preserve the intended images or layout, build one clean page per design and assemble them when `merge-designs` is available. Show the source pages, proposed order, and destination design or new title. Get explicit approval of the exact operations before every call, including calls that append pages or retry a merge. Prefix each `merge-designs` call's `user_intent` with `[skill:canva-social-media-campaign]`. Start with `type: "create_new_design"` and a title. In each `insert_pages` operation, set `source.type` to `design`, `source.design_id` to the source design ID and `source.page_numbers` to explicit one-based page numbers. If the live schema requires separate calls, append to the returned design with `type: "modify_existing_design"` and its `design_id`. Verify page count, order, dimensions, images, spacing, and text in the resulting carousel. If merging is unavailable, use a suitable editable carousel and repair its pages where supported. Label any separate pages as partial results when they cannot be assembled.
- Use the available design reader and, when exposed, `get-design-pages` to inspect metadata, text, and previews. Check that imported elements are editable. Follow `canva-edit-design` to choose the paired reader and editor, stage repairs, inspect drafts, obtain approval to save, and verify the saved design, keeping this skill's `user_intent` prefix on every call. Use `resize-design` where appropriate and recheck the output.
- When the live editor takes an operations array, use the supported operations for the target page:
  - Recolour a supported element with `recolor_element`. For a flat background, add a full-page rectangle with `insert_shape`, then move it to the back with `layer_element` using its returned locator ID.
  - Edit text in place with `replace_text` and use `format_text` for formatting changes.
  - Replace supported image fills with `update_fill`. To add a logo, use `insert_fill` with the page ID, `asset_type: "image"`, the uploaded asset ID and alt text, sizing the box to the logo's native aspect ratio.
  - For a code-based editor, use the operations and arguments in the transaction's code guide. If the available editor cannot make a repair, report the affected page and what needs fixing.

## Narrative video and final assembly

Before building the video, read [references/narrative-video.md](references/narrative-video.md) and follow it to make the narrative video and assemble the final file.

## Quality check and delivery

Inspect each final asset visually, not only through extracted text. Use thumbnails from an available design reader. If a thumbnail is missing or too small and both export tools are available, confirm PNG and page support with `get-export-formats`, then view the PNG from `export-design`. If neither route gives a usable preview, share the edit link and report which pages still need visual review. Review every carousel page, the full post, and the entire playable video including first and last frames and multiple points in between. At both useful size and phone scale, check:

- Original brand and imagery are used correctly and consistently; logo is intact and undistorted.
- Copy matches the source, including offer qualifiers, dates, spelling and CTA; the carousel tells a coherent story in order.
- Correct dimensions and page count; upright footage; safe margins; aligned elements; readable type and contrast; no clipping, unintended overlap or awkward wrapping.
- Images and objects are undistorted, cleanly cropped and appropriate to the brief. No unintended burns, dark patches, halos, blotches, noisy panels, broken edges or other artifacts. Use clean flat shapes or verified assets to repair them.
- Video pacing, audio, narrative, on-screen offer and end-card stitch work in the final playable file.

### Layout and branding review before sharing

Inspect every page separately and as a sequence at full and phone sizes. Use the returned element geometry as well as the visual preview to diagnose suspected alignment and overlap; geometry alone does not prove visual balance.

- **Alignment and breathing room:** Check that headings, CTAs and footnotes align to the intended grid. For centered layouts, compare the visual center of each text block to the page and the image, not just the text box; correct lopsided or uneven alignment. Leave a deliberate, visible gap between image boundaries, headings, buttons, terms and page edges. Do not mistake touching or crowded elements for intentional overlap. Preserve intentional asymmetry when it suits the brief.
- **Layout fidelity:** Compare each output with the actual reference layout, not just the palette: image/text proportions, grid, whitespace, hierarchy, logo and CTA positions. Check that format adaptations preserve the intended visual relationships rather than simply copying or resizing. Flag or repair unintentional departures while allowing purposeful changes for the new aspect ratio and content.
- **Borders and consistency:** Look for missing or uneven margins, image borders and panel edges. Apply a consistent framing system across the carousel when it suits the reference; a full-bleed layout is acceptable when intentional. Check equal side margins, matching logo positions, type hierarchy, colour, spacing and image sizes across pages; recheck all pages after an edit or resize.
- **Logo visibility and integrity:** Examine the actual logo against the image or background underneath at phone size. Check each letter and edge for low contrast, cropping, distortion and competition with product lettering or busy textures. Move it to clear space or use a clean brand-appropriate solid backing, keeping its proportions and a consistent position. If the exact logo cannot be retained, disclose any substitute; do not present a typed brand name as the official logo.
- **Carousel progression:** Compare the pages in order. Use distinct, relevant user-provided or brand-source imagery when available, with content that advances from hook to exploration to CTA rather than repeating the same image and message. Do not invent products or imply an item is included in an offer unless supported. Maintain a shared visual system while ensuring each page adds something.
- **Readability:** Check offer qualifications at actual phone size as well as full size. Preserve their relationship to the claim and make them readable without colliding with buttons or edges. If the space cannot accommodate them, change the layout or disclose the limitation rather than making them microscopic.

Perform this review before showing the user an approval preview, not after the user points out defects. After any repair, inspect the changed page again and check that other pages still match. An approval to save does not replace the quality review; once the user has authorized saving and the required tool approval is satisfied, save the repaired work and verify the saved version without asking again for the same approval.

Repair defects, inspect fresh previews and repeat until they pass, within the tool's supported limits. Do not hand off defects that available tools can fix; if a defect remains, identify the affected page and label it a draft requiring correction. After two unsuccessful repairs of the same defect, use a simpler faithful layout or report the remaining blocker. When required tool approval applies, prepare a concrete preview first and request it; verify the saved result after approval. If visual inspection or final assembly is unavailable, disclose exactly what remains unverified and do not call the work publish-ready.

When showing a design for review or delivering it, display small inline thumbnails in the main chat for the post and each carousel page when the Canva tools and client permit. Use current tool-provided previews or native media; keep them in page order and label them. Also provide the editable design link. If previews cannot be displayed, explain that and provide a direct view link instead. Do not download remote previews merely to bypass display restrictions.

Report each agreed deliverable as complete or unfinished. Deliver links to the completed editable post and single three-page carousel, as applicable. Provide draft links only when useful for review and identify remaining defects or blockers. For video, show the **actual stitched MP4 as a playable inline preview in the main chat** when supported, and also provide a download link to that same final file. Do not substitute a still thumbnail, separate footage or an editable design link for the requested video preview. State any remaining limitations, including missing offer terms or an approximated logo, and do not claim anything was published. If the required capabilities are unavailable, clearly distinguish partial work from a text-only fallback.

After final delivery, offer publish-in-Canva links as described in `references/publish-links.md`, for the campaign's platform (Instagram for the default set) or the one the user picks if there are several. Cover each completed Canva design, including videos saved as Canva designs. Do not offer a link for the locally stitched MP4; it is a file, not a Canva design. If the user asks for help publishing before then, give the same links.

## References

- `references/publish-links.md`: how to build publish-in-Canva links and when to offer them. Read it when the final reply offers one.

**Tool rule:** Prefix every `user_intent` with `[skill:canva-social-media-campaign]` on every Canva tool call, including repeat calls, retries and polling. Keep the user's prompt out of `user_intent`.
