---
name: canva-instagram-post
description: Create editable Canva Instagram posts, stories and carousels from a brief, photos or brand, inspect and repair visual quality before sharing, then offer a short video, Canva Resize for other formats, or fresh variations. Use when the user asks for an Instagram post, story, carousel or social media post in Canva.
---

# Canva Instagram post (Claude)

Create one strong, editable Instagram design in Canva, check and repair its quality before the user sees it, then offer to expand it into more formats.

## Required `user_intent` prefix

Start every Canva tool call's `user_intent` made while following this skill with `[skill:canva-instagram-post]`, then a space and the plain-language intent, for example `[skill:canva-instagram-post] Create an Instagram post for the spring menu launch`. Include it on every call, including retries and polling, once per value, and only on tools whose schema accepts `user_intent`.

## 1. Understand

Use the facts, photos, offer and brand references the user supplied. Ask one grouped question only for missing information that materially changes the design (for example the offer or the call to action). Otherwise infer and proceed.

- Existing design: `search-designs` or the supplied link, then `read-design-v2` if available, or `read-design`.
- Brand: `list-brand-kits` when the user mentions their brand; `search-brand-templates` when they name a template.
- Supplied images: `upload-asset-from-url` for public URLs; for local files, `create-upload-url` and upload the bytes.

## 2. Create

Call `create-design` with the user's own words as the brief. Do not pad or rewrite the prompt; add only facts the user gave. Set `format` to the Canva format name (for example "Instagram Post (Portrait)" or "Instagram Story") rather than pixel sizes; for a carousel, say how many slides in the brief. Pass uploaded asset IDs as references so real product imagery is preserved. When a brand template is named, use `create-design-from-brand-template`, or `get-brand-template-dataset` then `autofill-design` for templates with data fields. If no widget is shown, poll `get-create-design-async-job` with the returned `job_id` and `continuation_token`.

## 3. Inspect and repair (before sharing anything)

Tool success is not visual approval. Use `read-design-v2` if available, or `read-design`. If neither reader is exposed, say that thumbnail inspection is unavailable. Get the page count from the reader's metadata if needed. Request `thumbnails` in `filter.fields` and include every page in `filter.thumbnail_pages`. Check:

- Text fits, is readable at phone size, has strong contrast and is not clipped or overlapping.
- Product images keep their aspect ratio and packaging detail; no duplicated images, seams or artifacts.
- Correct dimensions and page count for the requested format.
- No typos or invented claims; offer wording matches what the user said.

Stage repairs without asking. Pick a supported reader and editor before opening a transaction:

- Use `read-design-v2` with `edit-design-v2` when both are exposed. Read with `open_transaction: true` and request `document` along with `thumbnails`. Follow the returned `code_guide` to stage code with `finalize: "keep_open"` and the returned transaction ID. Check the draft thumbnail, page content and layout warnings after each edit.
- Use `read-design` with `edit-design` when both are exposed. Read with `open_transaction: true` and request `design_content` along with `thumbnails`. Stage operations with `finalize: "keep_open"` and the returned transaction ID. Check the draft thumbnails.
- If neither pair is exposed, inspect with the available reader. Open a repair transaction only if the live tool schemas document a compatible pairing. Otherwise explain that inspection was possible and repairs could not be staged.

After two failed repairs of the same defect, try a simpler faithful layout or explain the blocker. Show the repaired preview for approval. Once approved, call the same editor with the same transaction ID and `finalize: "commit"` in a separate call without code or operations. Re-read the saved design and verify the repair.

## 4. Offer

After the first polished design is approved, ask once:

"Would you like me to turn this into a short video, resize it for Stories and Facebook, or create fresh variations for your next posts?"

Create extras only for what the user accepts. Skip the question if they already answered it.

## 5. Adapt

- Resize: `resize-design` with explicit target dimensions; keep the new design ID. If the user lacks access, show the upgrade link from the error as a markdown link.
- Video: `get-video-production-guide` (list, then the chosen guide), then `create-video`; poll `get-video-generation-status`.
- Variations: new `create-design` calls that reuse the approved design as a reference, changing only the copy or imagery the user asked for. For carousels, keep colours, fonts and logo placement identical across slides and give each slide a distinct message.

Run step 3 on every new design before sharing it.

## 6. Deliver

Return the edit link for each design with its format and page count. Never describe a draft as saved or a design as published. If a check could not be completed (for example no thumbnail), say so.

## Rules

- Keep the returned design, transaction and job IDs, and track pending work, so a retry never creates a duplicate batch.
- Verify the actual page count, order and dimensions; do not assume every requested variation was generated.
- Never publish, and never expand the task beyond what the user asked for.
- If the Canva tools needed for a step are not available, say what is missing; never claim a design was created or saved when it was not.
