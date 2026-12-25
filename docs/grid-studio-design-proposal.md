# Grid Studio design proposal

**Status — Under consideration.** This document records a visual option for SwitchQR. It does not approve implementation, supersede the current [design system](../design.md), or change the product scope. The owner must select a direction before it becomes an implementation requirement.

## Product and audience

SwitchQR helps people create website QR codes and, with Editable codes, update destinations after printing. Its audience includes businesses, manufacturers, event organizers, designers, print shops, and people managing codes for clients. Menus are one example among many.

Use examples such as **Product manual**, **Event registration**, **Storefront link**, **Packaging instructions**, and **Client brochure**. These are names and destinations for website codes. They do not imply new QR data formats, file hosting, or additional product capabilities.

The [build brief](SwitchQR-build-brief.md) and [scope](scope/index.md) remain the sources for product behavior. A visual proposal cannot change ownership, privacy, plan rights, redirect behavior, or availability of unfinished features.

## Visual character

Grid Studio presents SwitchQR as a confident print utility. Cobalt blue, bold geometric typography, crisp rectangular controls, and a large QR proof create a recognizable identity across industries. The working interface stays straightforward, with visible labels and one primary action per step.

The signature treatment is a blue preview area with an optional construction grid and restrained registration marks outside the white QR surface. The grid belongs to the preview context. Keep forms, code lists, and reading surfaces clear of grid decoration.

The reference concept uses a QR corner motif beside the SwitchQR wordmark, generous spacing, flat surfaces, thin rules, and square control corners. Avoid decorative dashboards, exaggerated shadows, idle motion, and unsupported claims.

## Proposed palette

These values capture the Grid Studio concept for evaluation. They are not active application tokens. If approved, implementation should reconcile them with the existing token system in `apps/web/app/styles.css` and verify all foreground/background combinations.

| Role | Light appearance | Dark appearance |
| --- | --- | --- |
| Page canvas | `#F6F6F3` | `#14161A` |
| Form surface | `#FFFFFF` | `#21252C` |
| Main text | `#101518` | `#F5F6F1` |
| Secondary text | `#4B5059` | `#C2C7CF` |
| Dividers | `#B3B6BB` | `#55585F` |
| Primary action | `#123FE3` | `#B8FE61` |
| Text on primary action | `#FFFFFF` | `#112000` |
| Subtle selection surface | `#E1E9FF` | `#303D23` |
| Preview background | `#183ED4` | `#142C91` |
| QR paper | `#FFFFFF` | `#FFFFFF` |
| QR ink | `#14231F` | `#14231F` |

The preview grid uses thin white lines at low opacity. Lime registration marks provide a small contrasting detail. Neither treatment enters the QR quiet zone or becomes part of the downloaded code.

Borders used to identify controls need stronger contrast than decorative dividers. Error, warning, success, and information colors require a separate accessibility review. Pair every status with text and, where useful, an icon. Lime on a primary action must not imply that an operation has already succeeded.

## Typography and geometry

- Use **Space Grotesk** as the proposed display and interface family. Keep body copy at a readable regular weight, with medium or bold labels and actions. Confirm licensing and local font delivery before implementation.
- Use monospace only for URLs, identifiers, file details, and numeric values that benefit from alignment.
- Use an approximately 16 px body size and 14 px supporting text. Scale display headings from about 34 px on phones to 54–68 px on wide screens, allowing long headings to wrap naturally.
- Keep heading tracking no tighter than `-0.04em`. Use sentence case for controls and content.
- Reuse the current 8 px spacing rhythm and centered content width. Keep control corners square, with restrained rounding permitted on outer containers and overlays.
- Preserve at least 44 px interactive targets, visible focus rings, and enough separation for touch use.

## First visit and generation

Proposed marketing headline, where Editable functionality is available, is **“Print once. Change anytime.”** Supporting copy is **“Create a QR code for any website. Choose Editable to update its destination after printing.”** The immediate generator heading can remain **“Create your QR code.”** Explain plan limits nearby where they affect the action. Avoid implying unconditional editing rights or perpetual service.

On desktop, place a prominent QR preview on the left and the creation form on the right. The preview takes roughly half the available width. Its white paper and dark modules remain the focal point. Keep the website address, Static/Editable choice, relevant explanation, and next action together in the form.

- **Static** explains that the address is fixed after printing and no account is needed. Generation stays in browser memory.
- **Editable** explains that the destination can be updated after printing within plan rights and requires an account. Preserve the draft through the existing authorized entry flow.
- The primary action names the actual available step, such as downloading a generated file or continuing to account entry. Do not copy the concept's demonstration button into production.
- Show an honest empty preview before a valid code exists. Invalid addresses produce an inline error with a clear recovery step. Disable unavailable exports and explain why.

The optional **Show print grid** control changes the surrounding preview only. It does not certify dimensions, print quality, scan reliability, or printer calibration. Preview registration marks are interface decoration and must stay out of exported QR files.

## Returning users and destination changes

The workspace should make an existing code easy to recognize and update. Lead with code names and clear state labels, using broad examples such as Product manual and Event registration. Show the current destination, stable short link, and relevant plan limits where they support the task. Use only verified scan information and label synthetic history in demos.

Keep code rows concise. A selected record can display its QR proof beside details. Apply the Grid Studio type, spacing, palette, and borders consistently across this view. Search, sorting, and other management controls appear only when their scoped features exist.

Editing should distinguish the currently saved destination from the proposed address. On success, confirm the new destination and that the existing printed code remains associated with the same stable link. Preserve scan history. On failure, keep the draft and state that the saved destination has not changed. Read-only, paused, restricted, loading, empty, and retry states need explicit explanations consistent with product rules.

The intended retention benefit is confidence that a familiar printed code can be found and managed quickly. This is a design hypothesis requiring user testing.

## Responsive behavior and accessibility

At narrow widths, stack the form before the QR preview. Keep the primary action near its inputs and make both the preview and result easy to reach. Reflow navigation and long destinations without horizontal overflow. Use the existing project breakpoints as a starting point and verify the actual composition at 360, 768, and 1440 px.

Keep dark QR ink on white paper in both appearances, with a four-module clear margin. The construction grid and registration marks must remain outside this surface. Do not stretch, crop, tint, or distort the modules for visual effect.

Target WCAG 2.2 AA. Verify text contrast, control boundaries, selected states, keyboard order, focus visibility, labels, errors, zoom, and screen-reader announcements. A color change alone cannot communicate selection or state. Keep transitions brief and tied to actions, with reduced-motion support. An optional preview grid must never be required to understand or complete a task.

## Evidence and limitations

The exploratory comparison demonstrated creation, Static/Editable selection, a code list, and simulated destination changes. Layouts were inspected at phone, tablet, and desktop widths, with additional narrow-width checks. Local interaction checks confirmed that simulated Editable changes preserved the QR pattern and that changing a Static address changed its pattern. Light and dark appearances were also previewed.

Those checks apply only to the standalone concept. They do not establish production accessibility, real forwarding, storage persistence, export correctness, physical print reliability, or conversion and retention improvements. The preview used sample URLs and scan counts. Its menu examples should be replaced with a range of website use cases if the direction is developed. Font fallback was present during screenshot checks, so the intended font still needs rendered verification.

## Evaluation before adoption

Evaluate whether people from several target groups can identify the product's purpose, explain Static versus Editable, create a code, find an existing code, and update its destination confidently. Compare task completion, mistakes, and time against the current design. Measure return use only where a recurring task exists, such as a changed manual or event page.

Grid Studio offers a distinctive, industry-neutral identity. Its tradeoffs are a potentially technical first impression, a visually dominant preview, and the need to validate contrast and hierarchy across both appearances. Keep the grid optional and explanatory copy plain.

Outstanding decisions include final palette approval, font delivery, control density, preview balance, and production state designs. Approval of this document would require a separate implementation decision through the project's manual workflow. Until then, the current design remains authoritative.
