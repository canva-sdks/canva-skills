---
name: canva-thumbnail-maker
description: Create an editable Canva thumbnail or propose thumbnail concepts for a long-form YouTube video. Use when the user asks for a YouTube thumbnail based on a video link, local video file or provided stills.
---

# Canva YouTube Thumbnail Maker

Create an editable 16:9 thumbnail that represents the user's video accurately. Start each Canva tool call's `user_intent` with `[skill:canva-thumbnail-maker]` and a space when the schema accepts that field.

## 1. Understand the video

Use the video link, accessible attachment or supplied stills, plus any title, topic and brand direction the user gave. Use `list-brand-kits` if they ask for an on-brand thumbnail. A video link alone is reference material. For an ideas-only request, return concepts grounded in the available video details without creating a design.

## 2. Research and select frames

- When the host can browse and view images, sample recent thumbnails in the same category. Start with the last 30 days and note the sample size, date range and visible view counts. Use recurring patterns such as contrast, text size and subject placement as design guidance. Public views indicate reach, and click-through rate requires separate data. Continue with the supplied brief if research is unavailable.
- For an accessible local video, sample frames with `ffmpeg` when available. Use timestamps from chapters or the brief to find the most relevant moments. For a playable YouTube link, seek and capture representative stills with browser tools if the host can do so. If the host cannot access actual frames, ask for stills or the original file. Use real frames for the hero.
- Choose a sharp frame with a clear subject, space for short text and an open bottom-right corner for the duration badge. Use wording grounded in the video's topic and the user's title. When comparing several good frames, explain the trade-off in a line.

## 3. Build in Canva

- Upload the selected frames the user owns or is allowed to use. Use `create-upload-url` for local files or `upload-asset-from-url` for supplied public stills. Follow the live upload instructions and retain the asset IDs.
- Use `create-design` with the `YouTube Thumbnail (Landscape)` format and the selected asset IDs in `references`. Use the chosen `brand_kit_id` when applicable. Specify which still the design must preserve, the exact headline and any evidence-backed composition guidance. Express patterns from other channels in words and use the user's own images, text and brand assets in the design.
- If there is no creation widget, poll a pending job with `get-create-design-async-job` using the returned job ID, latest continuation token and polling policy. If the widget handles polling, use the completed design when its ID is available. Ask for the edit link if the host withholds the ID. Keep the original job on retry.

## 4. Check and deliver

Use the exposed Canva reader to inspect the thumbnail and dimensions. Make sure it is 16:9, the real source frame is intact, text reads at phone size, and edges and the duration-badge area are clear. If the hero was altered, restore the uploaded frame with a compatible reader/editor pair using the `canva-edit-design` workflow. Preview staged edits and verify the saved design after approval and commit.

Return the Canva edit link, source timestamp when known, and any research or preview limitation. If Canva is unavailable, say when you could only provide a brief. Leave the thumbnail unpublished.
