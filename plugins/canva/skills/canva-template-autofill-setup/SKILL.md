---
name: canva-template-autofill-setup
description: Turn a Canva design into a reusable, fillable template. Use when someone wants to reuse, repurpose, scale or bulk-generate from a template, fill a design from emails, CRM, sheets or other data, or prep a design for autofill (e.g. "I'll use this deck every week with fresh data", "make this fillable", "tag this template"). Maps every text, image and chart element to named data fields, shows the schema for approval including what stays fixed, tags a working copy, checks the layout against the original, and hands back a reusable design. Not for one-off designs, resizing across social formats (use canva-resize-for-social-media), or filling a design that is already tagged.
---

# Canva Template Autofill Setup

Prepares a Canva design so it can be filled with new data again and again, with quality controlled by a human-approved field schema. The result is a regular tagged Canva design the user keeps and reuses. It is not published as a brand template unless the user asks. This skill sets up the template. It does not fill it.

## When to use

The user has a Canva design or brand template and wants to reuse it with changing content. They rarely say "autofill" or "tag". Typical phrasings:

- "I want to reuse this deck every time with new content."
- "Make this template fillable from my emails / CRM / sheet."
- "Set this up so I can generate one per client / week / customer."
- "Prep this template so Claude can fill it for me."

Input: a Canva design or brand template link URL. If the user gives neither, ask whether they want Claude to create a new design for them, or point them to Canva's template library to pick one: https://www.canva.com/templates

## Workflow

1. **Clarify intent (one short question at most).** Confirm the data source they plan to fill from (Gmail, CRM, sheet, etc.) and how often they'll reuse it. This shapes how detailed the fields should be. If they already said, skip. If there is no existing design and the user wants a new one created, first confirm what the template is for (e.g. pitch deck, client report, weekly update) and create a design that fits that purpose. Never tag a blank or generic design.

2. **Make a working copy.** Never edit the original. Copy the design (`copy-design`). If the input is a brand template, create an editable draft from it (`create-brand-template-draft`) and work on that instead. Keep the original's design ID so you can compare against it later.

3. **Read the full design.** Open an editing transaction (use the available `read-design` or `read-design-v2` with `open_transaction: true`) and read every page. Inventory each text block, image, and chart, noting its page, role, locator ID and placeholder text. Check whether the design already has a dataset (`get-design-dataset`); if it does, extend it rather than overwrite.

4. **Propose the field schema. Do not tag yet.** Present one table with:
   - Field name in `snake_case` (e.g. `deck_title`, `problem_1_title`, `statistics_chart_1`)
   - Where it appears (pages / elements)
   - Current placeholder text
   - Field type: text, image, or chart

   Rules for good fields:
   - Fields repeated across pages (nav logo text, cover and closing company name, contact details) share one field, filled once.
   - Name by meaning, not position, so the schema survives layout changes.
   - Split title and body for repeating blocks (`problem_1_title`, `problem_1_body`).
   - Tag charts as `chart` type, one field per chart.
   - If a text box mixes a label and a value (e.g. "Presented By : Lars Peeters"), tag the whole box and note that the fill value must include the label.

5. **Ask what stays fixed.** List elements you propose to leave untagged (section headings, table of contents, framework labels like Vision / Mission / TAM / SAM / SOM, brand photos, logos, nav, page numbers) and let the user confirm or change. Fixed elements are what keep the template on-brand at scale.

6. **Wait for approval.** This is the quality checkpoint. Do not apply tags until the user approves or edits the schema.

7. **Apply tags.** Tag one page first, including a chart if present and supported. Use the editor paired with the reader: `set_autofill_field` in `edit-design-v2`, or `update_autofill_field` in `edit-design`. Follow its live schema and supported element types, then tag the remaining pages. Only set labels. Never move, resize or restyle anything.

8. **Quality check, then save.**
   - Compare each page's thumbnail with the original's. Nothing should have shifted, overlapped or changed.
   - Canva's layout checker may list overlaps that already exist in the original (photos behind a nav bar, oversized titles running off the page). If they also exist in the original and tagging didn't change any geometry, commit with `commit_despite_warnings: true`. Fix any warning that tagging itself caused.
   - Show the staged preview and obtain any save approval required by the editor. Commit the transaction, then read the dataset back (`get-design-dataset`) and confirm field count and types match the approved schema, with charts registered as `chart`.

9. **Hand back.** Share the tagged design link and a grouped field table (cover/closing, sections, charts). State how many fields were created and what was intentionally left fixed. Do not publish a brand template unless the user asks. If they do and publishing is denied, report it plainly and give them the manual route (Share, then Publish as brand template).

10. **Offer the next step.** Ask if they'd like Claude to fill a copy now from their data source (`autofill-design` with the tagged design's ID, creating a new design each time), and ask about any fill preferences (for example, which company details to show on the cover).

## When the user then fills the design

If the user asks to fill the tagged design (from Gmail, a web search, dummy data, etc.), run this check on the result before handing it back:

- Fill into a new copy (`autofill-design` with `design_id`, not in place) so the tagged design stays reusable.
- View every page's thumbnail and compare with the original layout.
- Keep each value close to the placeholder's length. Large display text (cover title, "Thank You") must stay on one line. Short fixed-width boxes (contact details, phone numbers) wrap easily, so shorten the value.
- For chart fields, leave the first header cell empty or a plain label and check the legend for a stray extra series.
- If text wraps, spills into another element or overlaps a photo, shorten the value and refill with `update_in_place` on the filled copy, then re-check.

## Guardrails

- Never modify the original design or template; always work on the copy.
- Never apply tags before the user approves the schema.
- Never publish as a brand template unless the user asks.
- If a tagging call fails or an element can't be tagged, report it plainly and leave it fixed rather than guessing.
- Don't invent data. Placeholders stay as placeholders until a fill step supplies real content.
- Keep the user's brand intact: don't change colors, fonts, layout or copy while tagging.

## Output

A tagged Canva design the user can reuse, with a verified autofill dataset and a layout that matches the original, plus a short summary: link, field count by type, and the list of fixed elements.
