# Publish-in-Canva links

**Last verified:** 2026-12-08  
**Scope:** Production Canva (`www.canva.com`) only. The platform values carry production app IDs and do not work in other environments.

A publish link opens a saved design in the Canva editor with the publish menu, or one platform's publish screen, already open. The user connects their account, reviews the post and publishes it in Canva. The agent never publishes or schedules anything.

## Offer

Offer once, after the final delivery, in one line: "When you're ready to post, I can give you a link that opens it in Canva ready to publish to <platform>." Name the platform from [Choose the target](#choose-the-target). Give links only if the user accepts, and do not repeat the offer.

## Build the link

1. Start from the plain editor URL that a tool returned for the design, usually the `urls.edit_url` field or the edit link from the design reader: `https://www.canva.com/design/<id>/<ext>/edit`.
2. Do not append `ui` to a URL that carries a token such as `_sat`. If the only URL available has one, remove its query string to get the plain edit link, give that, and say a publish link is not available for this design. If that does not leave a plain `/design/<id>/<ext>/edit` URL, give no link.
3. Never show the user a URL that contains `_sat` or any other token.
4. Add `ui=<value>`: use `?ui=` when the URL has no query string, otherwise `&ui=`.
5. Paste the value exactly as written below. Never build, decode, edit or combine values.

## Values

| Target | `ui` value |
|---|---|
| Publish menu (all options) | `eyJBIjp7ImEiOnRydWV9fQ` |
| Instagram | `eyJBIjp7IkQiOnsiRSI6eyJBIjoiQUFHVy02U1pSR0kifX19fQ` |
| YouTube | `eyJBIjp7IkQiOnsiRSI6eyJBIjoiQUFHeXZpbFZRaUkifX19fQ` |
| Facebook | `eyJBIjp7IkQiOnsiRSI6eyJBIjoiQUFHU2pzeGpRQkkifX19fQ` |
| LinkedIn | `eyJBIjp7IkQiOnsiRSI6eyJBIjoiQUFHN2pKcE1fWTQifX19fQ` |
| Pinterest | `eyJBIjp7IkQiOnsiRSI6eyJBIjoiQUFIQUFBbFFXcVkifX19fQ` |
| X | `eyJBIjp7IkQiOnsiRSI6eyJBIjoiQUFIQUFJcHZYeW8ifX19fQ` |

Example: `https://www.canva.com/design/DAF1234abcd/AbCdEfGh/edit?ui=eyJBIjp7ImEiOnRydWV9fQ`

To re-verify, open each link while signed in to production Canva and confirm it lands on the named platform's publish screen. Update **Last verified** when you do.

## Choose the target

- The user named a platform in the table: use that platform's value.
- The design type implies one, such as an Instagram post or a YouTube thumbnail: suggest that platform and confirm it with the user.
- The design could go to several platforms: ask which one they are posting to. If they do not choose, use the publish menu value.
- The platform is not in the table (for example TikTok): use the publish menu value.

## What to tell the user

- The link opens the design in Canva ready to publish. They connect their account if needed, review the post and click **Post** in Canva.
- If you wrote a caption or hashtags, give them in one copyable code block to paste into Canva.

## Don't

- Say or suggest the design has been published or scheduled.
- Send a link before the design is saved and verified.
- Send publish links unprompted with every deliverable.

## Keeping copies in sync

This file is copied into each skill that offers publish links (`canva-instagram-post`, `canva-resize-for-social-media`, `canva-social-media-campaign`, `canva-thumbnail-maker`) so each skill works when installed alone. Change all copies together.
