---
name: restrained-print-utility-design-system
source: derived
character: "A precise print utility for a cafe menu or shop window. Quiet warm paper surfaces, ink text and one teal accent keep attention on the QR preview and the next action. Flat panels, crisp borders and short state transitions make the product feel reliable rather than decorative."
tokens: "Real values live in apps/web/app/styles.css. Read them there, never duplicate them here."
contrast: "Light: ink on canvas 15.28:1, muted on canvas 6.01:1, white on accent 6.49:1, control border on surface 4.03:1, focus ring on surface 6.49:1. Dark: ink on canvas 15.28:1, muted on canvas 10.33:1, dark ink on accent 10.72:1, control border on surface 4.37:1, focus ring on surface 8.75:1. Error, warning, success and info pairs pass 4.5:1 in both themes."
---

## Build mandate

You are a senior product designer. Every page ships as a complete, professional product surface: brand, real product specific copy, a considered layout with hierarchy, all states, supporting content and a footer. Full disqualifier list: the UI guide's bar.

## Character & direction

SwitchQR feels like a tool you trust before sending a menu to a printer. The wordmark carries a small QR corner motif. Teal marks primary actions, selection and focus, never decoration. Surfaces stay flat with subtle borders, and elevation appears only on overlays.

## Composition patterns

Use one centered content area. Generator pages lead with the title and mode choice, then a wider form column beside a narrower preview column. Below 768 px the order is form, preview, action. The workspace leads with quota and creation, then concise metrics and searchable code rows. Pricing compares plans plainly with demo labels. Public pages keep the same tokens with more room for instructions.

## Component & usage rules (do's and don'ts)

- Do use one primary button per step. Do not use accent colour for decorative fills.
- Do pair status colour with text and an outline icon. Do not signal state by colour alone.
- Do keep QR surfaces white with dark ink and a four module clear margin in both themes. Do not place gradients behind QR modules or simulate a real code in place of an empty preview.
- Do keep panels flat with a border. Reserve shadow for dialogs and overlays.
- Do use native controls with visible labels, linked errors and 44 px targets. Do not remove focus outlines.
- Do keep transitions short and tied to state changes. Do not add idle animation or decorative motion.
- Do label illustrative previews and disabled downloads honestly. Do not imply a code can be downloaded before QR generation exists.

## Responsive & accessibility direction

Target WCAG 2.2 AA in English. Check light and dark themes at 360, 768 and 1440 px. Never allow horizontal page overflow. Reduced motion removes nonessential transitions. Dialogs contain focus while open and restore it to the trigger on close. Empty, error, loading and retry states explain the next available action.
