---
name: canva-instagram-post
description: Create editable Instagram posts, Stories and carousels in Canva, or build a coordinated social media campaign from a design, website, document or product image. Use the campaign workflow when copy, crop or layout needs adapting across assets.
---

# Canva Instagram post

In Claude, follow the workflow below. On other hosts, follow the [shared Instagram workflow](references/shared-workflow.md).

Create the requested editable Instagram design in Canva. Check it before delivering it in your reply, then offer to expand it into more formats.

## Attribution

On every Canva tool call in this workflow, start `user_intent` with `[skill:canva-instagram-post]`, then a space and the intent. Include it once per value, including on retries and polls, whenever the tool schema accepts `user_intent`.

## Choose the workflow

For a coordinated campaign across placements or asset types, follow the [social media campaign workflow](references/claude-social-media-campaign.md). It covers brand extraction, per-format copy, carousels and short video. For dimension changes to existing artwork, use `canva-resize-for-social-media`. For one Instagram design, continue below.

## 1. Understand

Use the facts, photos, offer and brand references the user supplied. Ask one grouped question only when missing information materially affects the design.

- For an existing design, use its supplied link or `search-designs`, then inspect its pages with the reader in step 3. If the user already asked to adapt it, use it directly as the source in step 5.
- Use `list-brand-kits` for the user's brand and `search-brand-templates` for named templates.
- Use `upload-asset-from-url` for public image URLs. For local attachments, use `create-upload-url` and upload the original bytes as instructed if the host can access them. Report any reference you cannot use.

## 2. Create

- Pass the user's prompt verbatim as the `create-design` brief, with any context the user supplied. Add inferred style, layout or copy only when asked to enhance the prompt. Apply the quality checks after generation.
- Use a named Canva format such as `Instagram Post (Portrait)` or `Instagram Story` and keep any requested carousel slide count. Pass supplied design and uploaded asset IDs in `references`, and the selected `brand_kit_id` for an on-brand design.
- For a named brand template, create a copy with `create-design-from-brand-template`. To fill its fields, use `get-brand-template-dataset` then `autofill-design`.
- When no creation widget is shown and the job is pending, use `get-create-design-async-job` with the job ID, latest continuation token and the returned wait instructions. When the widget handles polling, use the completed design if the host provides its ID. If the widget withholds the ID, ask for its edit link to continue inspection. Keep the existing job and report any pending or unverified result.

## 3. Inspect and repair

Use `read-design-v2` when available or `read-design`. Get the actual page count, then request `thumbnails` in `filter.fields` and every one-based page number in `filter.thumbnail_pages`. Report any visual check you cannot perform. On every page, check:

- Text fits at phone size with readable contrast, correct spelling and clear space around dividers.
- Layers appear in the intended order. Product imagery keeps its proportions and packaging, with no duplicate layers or visible seams.
- Page count, order and dimensions match the request. Wording and claims match the user's brief.

Stage repairs without asking. Pick a supported reader and editor before opening a transaction:

- Use `read-design-v2` with `edit-design-v2` when both are exposed. Read with `open_transaction: true` and request `document` and `thumbnails`. Follow the returned `code_guide` to stage code with `finalize: "keep_open"`, the transaction ID and the affected one-based `page_index`. Check the draft thumbnail, page content and layout warnings after each edit.
- Use `read-design` with `edit-design` when both are exposed. Read with `open_transaction: true` and request `design_content` and `thumbnails`. Stage operations with `finalize: "keep_open"`, the transaction ID and the affected one-based `page_index`. Inspect the returned draft thumbnails.
- If neither pair is exposed, inspect with the available reader and report any repairs you cannot stage.

After two failed repairs of the same defect, try a simpler faithful layout or explain the blocker. When repairs are staged, finish them before asking once for approval of the preview. On approval, call the same editor with the same transaction ID and `finalize: "commit"` in a separate call without code or operations. Re-read the saved design and verify the repair.

## 4. Deliver and offer

Return the edit link, format and verified page count. Identify drafts and incomplete checks explicitly. When delivering the first design that passes inspection, offer the available follow-ups once. For example:

"Would you like me to turn this into a short video, resize it for Instagram Stories and Facebook, or create fresh variations for your next posts?"

Create extras only when requested or accepted. Skip the offer if the user already answered it.

## 5. Adapt

- Resize: call `resize-design` with the target pixel dimensions and keep the returned design ID. If access is denied and the result includes an upgrade link, show that link.
- Video: use `get-video-production-guide` to list guides and fetch the selected guide. Follow its inputs and `create-video`'s approval and AI-limit instructions. Poll `get-video-generation-status` as directed.
- Variations: reuse the inspected design as a reference and preserve claims. Translate naturally when asked. Respect the requested count and let the user choose separate designs or extra pages when unspecified. Use `create-design` for separate designs. Keep colours, fonts and logo placement consistent in a carousel and give each slide a distinct message.

Repeat step 3 and return the resulting edit links for each new design, including after merging or exporting.

## Safeguards

Keep design, transaction and job IDs so retries reuse pending work. If a required tool is unavailable, say which action could not be completed. Keep the work within the user's request and leave designs unpublished.
