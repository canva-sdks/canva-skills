---
name: canva-apply-brand
description: Use when someone wants to create a branded design and inputs a website, PDF, images, brand guidelines, logo or past design. Ask the users if they want to create a Canva Brand Kit to make the workflow faster next time. Captures the brand's look and feel, saves exact assets (always the logo and a product image if any) to the 'LLM Brand Assets' Canva folder, builds the kit, then creates a bespoke design for that brand and runs a mandatory quality gate before delivering.
---

# Apply Brand

Keep the user's original request and uploaded assets or link references in view throughout. Ask one question at a time. Never invent a logo, use stock photos, or generate brand imagery.

Prefix every supported Canva `user_intent` with `[skill:canva-apply-brand]` and a space.

## Part 1: Create the Brand Kit

1. **Find the source.** Use the supplied website, PDF, logo or design. If you only have a business name, ask for the website. If the user names an existing kit, find it with `list-brand-kits` (follow `continuation` until found) and skip to Part 2.
2. **Capture the parts.** Record the real logo, up to 4 colours (hex), heading and body fonts, and real photos. Note where each came from and whether it was observed or estimated.
3. **Capture the vibe.** Write a short vibe card from what you see: type hierarchy (scale, weight, case), colour behaviour (how much white vs accent), layout pattern (alignment, whitespace, image treatment), imagery style, and voice. Also name the brand's **signature move**: the one visual device that makes it recognisable with the logo covered (for example a slanted red sale band, or a serif headline on white with a thin red rule).
4. **Save exact assets.** Always save at least the **exact logo file** and **one product image**.
   - Find or create the Canva folder named exactly `LLM Brand Assets` (`search-folders`, exact match only; else `create-folder` with `parent_folder_id: "root"`). Never make a second one.
   - Upload originals with `upload-asset-from-url` using the source URL with no resize, quality or format parameters. Check the returned width and height match the source.
   - Name each asset `[type] Brand - description`. Types: `[logo]`, `[website]`, `[product-image]`, `[branded-layout]`, `[photography]`, `[other]`.
   - Move each into the folder (`move-item-to-folder`) and confirm with `list-folder-items`.
   - If an exact file doesn't exist (for example an inline SVG logo), say so and ask the user for it. Never redraw or substitute.
5. **Preview and confirm.** Show the logo, colours, fonts, photos and vibe card. Flag anything Canva can't hold (for example a licensed font) and propose a substitute for approval. Ask before saving.
6. **Build the kit.** Use a brand kit tool if available, otherwise Canva's Brand area in the browser. Each person has one personal kit: if one exists, say so and confirm before replacing or emptying it. Treat any auto-filled kit as a draft.
   - In the browser, open Brand in a new tab with this exact link: `https://www.canva.com/brand/?utm_source=canva-skills&utm_medium=referral&utm_campaign=canva-apply-brand`. The tags tell Canva the kit was built with this skill. Canva reads them once, when the page loads, then drops them from the address bar. Build the whole kit in that tab. If the tab reloads or you need another tab, open the link again before you continue.
   - Canva's Brand Kit Builder fills a kit from the user's reference (website, PDF or image), but it only runs when a kit is created. Never promise photos or logos on an existing kit.
   - "Upload files" opens a native file picker the browser cannot drive. Say so up front and ask the user to upload the logo and photo, or offer a regular Chrome route that needs their approval.
   - Fonts such as Jost may not exist in Canva's picker. Propose a substitute (for example Josefin Sans) and disclose it.
7. **Verify.** Reopen the kit and check every section against the preview. Fix mismatches. Report what actually saved, item by item. An upload alone is not a Brand Kit.

## Part 2: Create the design

1. **Read the folder.** Search for `LLM Brand Assets`, list it, and choose this brand's assets by their `[type]` names. Re-capture first if the logo or a product image is missing.
2. **Use a template if one fits.** Check `search-brand-templates` with the kit ID. If one suits the format and content, use `create-design-from-brand-template`.
3. **Otherwise use `create-design`.** Send the user's own words as the `brief`. **Do not add style, fonts, layout, headlines, claims or the vibe card.** Brand comes in through `brand_kit_id`, and the exact folder assets (extracted brand layout, logo, product shot) are used for the build. `references` is unreliable, so never depend on it.
4. **The folder's exact assets win** over anything Canva generates. Replace any stock or generated image, and any text stand-in for the logo, with the matching image from `LLM Brand Assets`.
5. **Never skip silently.** If a reference fails, tell the user straight away and offer a fix before continuing.
6. **Fallback: copy, then edit in the browser.** If `create-design` ignores the assets, or `read-design` / `edit-design-v2` reject their arguments, tell the user straight away, then:
   - Use `copy-design` on the closest approved layout (for example the brand's last post).
   - Open the copy in the Canva editor in the browser.
   - Change the copy by double-clicking the text, selecting all, and typing. Check the font and size after each edit.
   - Switch the Brand panel to the right kit.
   - Do not click the font samples in the Brand panel: that inserts a stray text box. Use undo if it happens.
7. For Instagram, also use the `canva-instagram-post` skill.

## Part 3: Bespoke design and quality gate (mandatory, never skip)

The created design is only a starting point. Restyle it with `read-design` (`open_transaction: true`) then `edit-design-v2`. Do not re-prompt. Repairs are pre-authorised. The design is **not finished** until it passes the gate below.

**Order of work:** capture → design plan → build with exact assets → apply kit colours and fonts → 7-item gate. Before the gate, confirm the active kit in the Brand panel is the right one.

### A. Make it bespoke
Before editing, write a 3-line design plan for THIS brand, derived from its vibe card: (1) the signature move you will use, (2) the layout skeleton (where headline, image, CTA and logo go), (3) what to avoid because the brand never does it. Build a fresh layout for each brand and request. Never reuse another brand's layout or a generic template.

- **Imagery:** use the exact assets from the folder at their true aspect ratio. Remove generated or stock images if exact assets were given.
- **Type:** match the brand's headline style. If the font isn't in Canva, use the closest and say it's a substitute.
- **Colour:** use the accent as sparingly (or as loudly) as the brand does.
- **Logo:** use the exact `[logo]` asset. To resize, remove and re-add at true aspect ratio.

### B. Quality gate (run after EVERY apply, before commit)
Look at the returned preview and score each item pass or fail. Fix every fail, re-apply and re-check. Allow at most two fix rounds, then stop and tell the user what remains.

1. **Brand feel:** with the logo covered, would someone recognise the brand? Does the signature move appear?
2. **Hierarchy:** one dominant headline and one clear call to action.
3. **No pasted-on look:** images and logos are never loose white or coloured boxes on a coloured background. Frame them (card, border, shadow), blend them, or place them on matching colour.
4. **Alignment:** text alignment is set deliberately (centre text in buttons and bands, never default left). Items in a row share a centre line. Margins are even. Nothing is off the page unless it is an intentional bleed.
5. **Readability:** contrast is strong and every text element is legible at phone-feed size.
6. **Exactness:** exact assets used, true aspect ratios, no clipped or stretched images, no duplicate layers.
7. **Warnings:** classify every `layout_warning` as fixed or as intentional layering (write the reason). Use `commit_despite_warnings: true` only when every remaining warning is intentional.

### C. Deliver
Commit only after the gate passes. Return the links and a short gate report: each of the 7 items marked pass, with any deviation or anything you could not verify. Also disclose any copy Canva wrote, any asset that isn't an exact original, any photo whose licence is unchecked, and any font substituted. State which route was used (generated and restyled, or copy-and-edit), and flag any leftover content from a previous kit or brand (for example old brand voice text, photos or logos). If the preview cannot be inspected, say so instead of claiming a pass.
