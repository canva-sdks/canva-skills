---
name: canva-thumbnail-maker
description: Create editable Canva YouTube thumbnails from a user's video or stills. When browser tools are available, research top thumbnails from the last 30 days in the video's category and use their design patterns to build a thumbnail with the user's real frames. Use whenever the user wants a YouTube thumbnail or thumbnail ideas, even if they only paste a video link.
---

# Canva Thumbnail Maker

Build an editable Canva thumbnail that follows the patterns of what is performing best now in the video's category, using real frames from the user's own video (no stock or invented imagery).

Prefix every supported Canva `user_intent` with `[skill:canva-thumbnail-maker]` and a space.

Discover the available tools and check their live schemas before starting.

Create a task list first: one task per phase plus a final check. Phases 2 and 3 are independent; run them together.

## 1. Understand
Get the video (YouTube link or local file) or supplied stills, category/topic, title, and any brand kit, face or text the user wants. If the request is for ideas only, return concepts grounded in the brief. Infer the rest; don't stall on questions. State your understanding in 1-2 lines.

Use an available page-fetch tool for the title, description, and chapters. Use `list-brand-kits` if available and relevant.

## 2. Research (last 30 days)
Use browser tools for this research and request access if needed. If you cannot view current thumbnails, continue with the user’s brief and disclose the research limit.
- Search 2-3 queries for the category: `youtube.com/results?search_query=<query>&sp=CAMSAggE` (This month + View count; if it doesn't apply, set both in Filters).
- Capture the top 8-10 videos: title, views, age, thumbnail image, ID. Screenshot to actually see them.
- Record per thumbnail: composition, face/expression, exact text (words, style, colour, position), palette/contrast, graphic devices, clear bottom-right corner.
- Keep the 3-5 patterns that repeat, with counts (e.g. "6 of 9 use one oversized white word"). Show the user the summary with views and dates.

## 3. Choose frames
- **Local file:** extract 40-80 frames with ffmpeg when available (denser at chapters).
- **Provided stills:** compare the images directly and use the best frame for the brief.
- **YouTube link:** in the browser, seek with `document.querySelector('video').currentTime = <s>` and screenshot. Don't download from YouTube. Screenshots are lower resolution; offer to use the original file for a sharper result. If playback is unavailable, use an accessible, authorized release of the same video or ask for stills or the original file.

Pick the best 2-3 frames: one clear subject at phone size, strong colour and contrast, sharp, expressive face if winners use faces, space for text, bottom-right clear, honest to the video. Give one line of reasoning each.

Use `remove-background` if available and a cut-out is needed.

## 4. Build in Canva
1. Describe the winning thumbnails’ recurring patterns as style guidance. Upload a third-party thumbnail as a style reference only if the user is allowed to use it.
2. Upload the exact chosen frames: `create-upload-url` for local files (follow the returned upload instructions), or `upload-asset-from-url` for accessible public stills. Keep their media IDs.
3. Call `create-design`: format "YouTube Thumbnail (Landscape)", `references` = any permitted style thumbnails then chosen frames (`brand_kit_id` if requested). Send the exact video frames and keep the brief unpadded. State: which references are style-only and which are the footage to use; text (3 words max, from the user's title, not copied); the patterns in plain words; keep bottom-right and edges clear. Do not copy another creator's thumbnail, face, text or logo.
4. Follow the returned polling instructions. If a widget owns the job, leave polling to it. If direct polling is required and `get-create-design-async-job` is available, use the existing job ID, latest continuation token, and returned wait interval. Ask for the edit link if the widget withholds the design ID.
5. Inspect the result using a thumbnail from an available design reader. If no usable thumbnail is available and both export tools are exposed, confirm PNG support with `get-export-formats` and inspect the PNG from `export-design`. Check that the source frame is intact, the canvas is 16:9, text is legible at phone size, and the subject and bottom-right corner are clear. If the source frame was altered, use the paired reader and editor in `canva-edit-design` to restore it. Preview the staged repair and verify the saved result after approval. If no preview can be inspected, give the edit link and report the outstanding visual check.

## Final reply
Short: Canva link, the 3-5 patterns used (with date range and sample size), frames and timestamps when known, and limits (low-res frames, small sample or unavailable research). "Best performing" means high-view videos from a one-month sample, not a CTR guarantee.

End with: "Would you like fresh variations of the thumbnail, create a new video, repurpose this video for Instagram, or publish it to YouTube?" Create extras only if accepted. If the user chooses to publish, follow `references/publish-links.md` with the YouTube value; they publish it in Canva. Never call drafts saved or designs published.

## References

- `references/publish-links.md`: how to build publish-in-Canva links and when to offer them. Read it when the final reply offers one.
