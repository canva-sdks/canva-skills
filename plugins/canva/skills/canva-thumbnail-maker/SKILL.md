---
name: canva-thumbnail-maker
description: Create editable Canva YouTube thumbnails from a user's video or stills. When browser tools are available, research top thumbnails from the last 30 days in the video's category and use their design patterns to build a thumbnail with the user's real frames. Use whenever the user wants a YouTube thumbnail or thumbnail ideas, even if they only paste a video link.
---

# Canva Thumbnail Maker

Build an editable Canva thumbnail that follows the patterns of what is performing best now in the video's category, using real frames from the user's own video (no stock or invented imagery).

Prefix every supported Canva `user_intent` with `[skill:canva-thumbnail-maker]` and a space.

Create a task list first: one task per phase plus a final check. Phases 2 and 3 are independent; run them together.

## 1. Understand
Get the video (YouTube link or local file) or supplied stills, category/topic, title, and any brand kit, face or text the user wants. If the request is for ideas only, return concepts grounded in the brief. Infer the rest; don't stall on questions. State your understanding in 1-2 lines.

**Tools:** `web_fetch` (title, description, chapters), `list-brand-kits`.

## 2. Research (last 30 days)
Use the built-in browser if available (`request_access` for youtube.com if needed). Never fetch YouTube with curl/python. If you cannot view current thumbnails, continue with the user’s brief and disclose the research limit.
- Search 2-3 queries for the category: `youtube.com/results?search_query=<query>&sp=CAMSAggE` (This month + View count; if it doesn't apply, set both in Filters).
- Capture the top 8-10 videos: title, views, age, thumbnail image, ID. Screenshot to actually see them.
- Record per thumbnail: composition, face/expression, exact text (words, style, colour, position), palette/contrast, graphic devices, clear bottom-right corner.
- Keep the 3-5 patterns that repeat, with counts (e.g. "6 of 9 use one oversized white word"). Show the user the summary with views and dates.

**Tools:** browser (`navigate`, `get_page_text`, `computer` screenshot). Thumbnail URL: `https://i.ytimg.com/vi/<id>/maxresdefault.jpg`.

## 3. Choose frames
- **Local file:** extract 40-80 frames with ffmpeg when available (denser at chapters).
- **Provided stills:** compare the images directly and use the best frame for the brief.
- **YouTube link:** in the browser, seek with `document.querySelector('video').currentTime = <s>` and screenshot. Don't download from YouTube. Screenshots are lower resolution; offer to use the original file for a sharper result. If playback is unavailable, use an accessible, authorized release of the same video or ask for stills or the original file.

Pick the best 2-3 frames: one clear subject at phone size, strong colour and contrast, sharp, expressive face if winners use faces, space for text, bottom-right clear, honest to the video. Give one line of reasoning each.

**Tools:** ffmpeg, browser `javascript_tool`, `remove-background` (for cut-outs).

## 4. Build in Canva
1. Describe the winning thumbnails’ recurring patterns as style guidance. Upload a third-party thumbnail as a style reference only if the user is allowed to use it.
2. Upload the exact chosen frames: `create-upload-url` for local files (follow the returned upload instructions), or `upload-asset-from-url` for accessible public stills. Keep their media IDs.
3. Call `create-design`: format "YouTube Thumbnail (Landscape)", `references` = any permitted style thumbnails then chosen frames (`brand_kit_id` if requested). Send the exact video frames and keep the brief unpadded. State: which references are style-only and which are the footage to use; text (3 words max, from the user's title, not copied); the patterns in plain words; keep bottom-right and edges clear. Do not copy another creator's thumbnail, face, text or logo.
4. Let the active widget poll. Otherwise, poll `get-create-design-async-job` with the existing job ID and latest continuation token. Ask for the edit link if the widget withholds the design ID. Check the result with the exposed reader or `export-design`: real source frame intact, 16:9, text legible at phone size, subject not covered, bottom-right clear. If Canva altered the hero, restore the exact uploaded frame using `canva-edit-design`. Preview the staged repair and verify the saved result after approval.

**Tools:** `upload-asset-from-url`, `create-upload-url`, `create-design`, `get-create-design-async-job`, `read-design`, `export-design`, `edit-design-v2`, `resize-design`.

## Final reply
Short: Canva link, the 3-5 patterns used (with date range and sample size), frames and timestamps when known, and limits (low-res frames, small sample or unavailable research). "Best performing" means high-view videos from a one-month sample, not a CTR guarantee.

End with: "Would you like fresh variations of the thumbnail, create a new video, or repurpose this video for Instagram?" Create extras only if accepted. Never call drafts saved or designs published.
