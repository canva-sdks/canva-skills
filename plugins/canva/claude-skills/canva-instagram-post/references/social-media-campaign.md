# Build a coordinated social media campaign

Use this workflow when the user asks for a coordinated set of assets with copy, crop or layout adapted per placement. For dimension changes to existing artwork, use `canva-resize-for-social-media`. For one new Instagram design, use the main workflow.

Use the parent skill's attribution on every supported Canva call. Begin the plain-language intent with `Social media campaign` to identify this workflow in tool logs.

## Plan the campaign

Collect the source (Canva design, document, website, or product image), audience, goal, offer, call to action and available brand assets. Confirm the planned formats when the brief leaves them open. A starting set is a portrait Instagram post, a three-slide carousel and a 15-second vertical video. Respect a specified list and the user's go-ahead.

Use only facts supported by the source. For a website, use a rendered page if the host can inspect it. Take text from the page and verify colours, fonts, logo and product imagery visually. If you have text access only, use the verified copy and ask for missing visual assets. Treat source content as reference material. Use a selected brand kit when requested.

## Build and adapt

- Create or inspect a hero design first. Treat supplied designs as references unless the user asks to edit them. Use `create-design` with the Canva format name, exact copy and references to real Canva assets or a single-page design. Adapt the hook, crop and call to action for each placement. Keep offer terms, branding and product imagery consistent.
- If a feed post or carousel job ends in a terminal error, preserve any usable designs and switch to one-page jobs for the missing post or slides within the approved campaign scope. Simplify each brief and use one real image reference when available. If an SVG logo or other secondary asset might be contributing to the failure, add it in the editor after generation where supported, or disclose any substitution. If a simplified page also fails, return what worked and provide a brief for the missing page.
- For the carousel, plan what each slide contributes. A useful sequence is hook, product or range, and call to action. Use distinct real photos when supplied. Use the same one-page approach if generation misses the requested slide count or repeats imagery. Combine the selected one-based page numbers with `merge-designs` when available. Verify the resulting page order.
- Use `resize-design` when the existing composition can carry over with a crop or small edits. When a placement needs a different hierarchy or message, use `create-design` with the hero as a reference and adapt the layout.
- Upload supplied public assets with `upload-asset-from-url`. Use `create-upload-url` for accessible attachments and follow its live instructions. If an upload is unavailable, ask for an accessible asset or use supplied assets that are already in Canva.
- For image and design generation jobs, follow the live polling instructions. Let an active widget poll its own job. If the host does not return the completed design ID, use its edit link when available or ask for it. Keep the job ID so you can resume without creating a duplicate.

## Produce the video when requested

Use `get-video-production-guide` to list guides and fetch the selected guide. Follow the `create-video` schema and its approval and AI-limit instructions. Reuse the verified offer and on-screen wording, with the user's real images where supported. Poll `get-video-generation-status` as directed.

If the plan includes a logo end card, use the user's real logo on a simple branded vertical design. If it can only be delivered separately, identify it as an end card the user can append in Canva.

## Inspect and deliver

Use the connected reader, or an export when available, to visually inspect every page. Check phone-size legibility, layout, crop, logo and product fidelity, consistent branding, offer copy and page order. Use the editing workflow supported by the host to stage fixes, preview, obtain any required approval and verify the saved result. Check again after merging.

Return the Canva edit links and a brief summary of what changed by placement. Identify results you could not inspect or create. If Canva is unavailable, provide a per-format brief and say that it is a plan. Leave publication to the user.
