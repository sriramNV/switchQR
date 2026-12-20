# 0004. Design system

**Date**: 2026-12-20
**Status**: Accepted

## Summary

SwitchQR should feel like a precise print utility. The live QR is the main visual element, with quiet surfaces and clear actions around it. Shared tokens and controls keep the generator, workspace and public pages consistent.

## Context

Feature 4 establishes the visual language before the generator and workspace are built. The brief defines a restrained print utility and the existing static export provides a small CSS foundation. The same controls must work in public pages and dense account screens.

## Requirements

- **AC-1**: Shared colors, type, spacing and shape tokens produce consistent light and dark surfaces across the generator and workspace.
- **AC-2**: A generator layout places inputs beside the real QR preview on wide screens and stacks them on narrow screens. An empty preview is explicitly a placeholder.
- **AC-3**: Shared controls expose keyboard focus, labels, errors, disabled and loading states. Interactive targets are at least 44 px.
- **AC-4**: Statuses use text and an icon with color. Dialogs contain focus while open and restore it to the trigger on close.
- **AC-5**: Layouts work at 360, 768 and 1440 px without horizontal page overflow. Reduced motion disables nonessential transitions.
- **AC-6**: QR previews remain dark on white with a four module clear margin. Theme changes never alter the encoded QR.

## Options considered

### Restrained print utility

Use the brief palette, a compact wordmark and a prominent preview. Shared CSS tokens keep the visual language close to the current scaffold. The team maintains the component styles and accessibility behavior.

### Component library theme

Adopt a component library theme for faster access to controls. Its defaults would need auditing and adjustment to match the print utility direction and static export.

## Decision

Use the restrained print utility direction from brief section 5. Extend the existing CSS token foundation and build reusable React controls in the web workspace. Impeccable 4.13.8 guides visual hierarchy, states, responsive behavior and craft review. Treat the generator and dashboard as Operate surfaces, pricing as Persuade, and help content as Read. Use the same visual identity with density and hierarchy suited to each task.

## Design specification

### Color and type

Use canvas #F7F8F6, paper #FFFFFF, ink #14231F, muted #50635C, accent #006B55 and mint #E2F5EC. Keep the existing dark palette as the starting point and add explicit semantic tokens for borders, focus, error, warning and success in both themes. Check contrast for each foreground and background pairing before acceptance. Reserve teal for primary actions and selection.

Use the system sans stack initially, with Geist when a locally bundled font is available. Use a fixed type scale of 0.875, 1, 1.125, 1.25, 1.5 and 2 rem for product controls and headings. Public headings may scale within the existing heading token. Use monospace for short links and numeric counts with tabular numerals.

### Layout

Limit content to 1120 px. Use an 8 px spacing scale, 12 px panel corners and responsive gutters. On wide screens use a wider form column and a narrower preview column. Stack below 768 px in form, preview, action order. Keep the preview square and white in every theme. Use the QR corner motif in the wordmark.

### Components and states

Provide Button, TextField, Select, RadioGroup, StatusBadge, Notice, Dialog, Panel and QRPreview primitives as needed. Use native elements where possible. Buttons have one primary action per step. Fields link labels and errors through accessible attributes. Interactive elements have default, hover, focus, active and disabled styles. Pending actions prevent duplicate submission and announce progress. Empty states explain the next action.

Use inline errors for fields and concise confirmations for saves. Dialogs support Escape and focus restoration. Use text and icons for status. Keep transitions short, limited to state changes, and honor reduced motion. Avoid decorative QR patterns, fake metrics and gradients behind QR modules.

### Surface hierarchy

The generator leads with the title and mode choice, then the input, customization and preview. The preview shows the actual encoded result when available. Before editable creation, label the preview illustrative and disable download. The workspace leads with quota and creation, then concise metrics and searchable code rows. Stack rows on small screens and keep actions reachable by keyboard. Pricing uses clear plan comparisons and explicit demo labels.

Use a consistent outline icon style alongside visible labels for unfamiliar actions. Keep content surfaces flat with subtle borders. Reserve elevation for overlays. Use 150 to 200 ms transitions for state changes only. Loading placeholders preserve the layout; empty, error and retry states explain the next available action.

### Boundaries

Keep presentation in apps/web. Components receive plain props and never access API credentials or persistence. QR encoding, download and account operations belong to their respective feature specs. Static placeholders never imply a downloadable code. Public pages use the same tokens with more room for instructions.

## Build plan

1. Define semantic tokens and theme styles, then demonstrate the generator layout with a neutral preview (AC-1, AC-2, AC-6).
2. Add reusable controls, feedback and dialog behavior using native semantics (AC-3, AC-4).
3. Check keyboard use, contrast, reduced motion and the three viewport widths. Add browser checks for layout and focus behavior (AC-1 through AC-6).

## Consequences

The shared vocabulary reduces visual drift. Maintaining custom controls requires accessibility tests and ongoing review. The system adds no runtime styling dependency.

## Follow-up

Verify actual contrast and keyboard behavior in the running app during development. QR generation and account journeys remain separate scope items.

## Rationale

The brief already specifies the print utility identity. Extending the existing CSS keeps the first local release small and gives later screens a consistent foundation.

