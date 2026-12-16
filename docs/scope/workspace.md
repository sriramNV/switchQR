# Owner tools and public pages

[SwitchQR scope](index.md) · Add everyday management, other formats and reporting.

## Owner tools

### 16. Dashboard search and actions · planned · needs a decision

Expand the owner list with thumbnails, hostnames, activity, search, sorting and quick actions. (basis: Brief §§3, 4 and 9. Reuse the owner list)

**Done when:** The code count, lifetime scans and today’s scans agree with saved data. Loading, empty, no results, quota, paused, read only and error states offer clear actions.

- [ ] Design it (spec): `/architect dashboard search and actions`

### 17. Account settings · planned

Let the owner see their email and edit their display name. (basis: Brief §§3 and 6. Reuse the profile save from the skeleton)

**Done when:** The name survives a refresh, failures keep the previous value and a change affects only the current owner.

- [ ] Build it: `/develop account settings`

### 18. Daily scan history · planned · needs a decision

Explain that Recorded scans count requests, including repeats and automated previews. Show the last activity time, a daily chart and an accessible table. (basis: Brief §§2, 4 and 6. Aggregates avoid individual visitor profiles)

**Done when:** Free shows seven UTC days plus the lifetime total. Pro shows up to 90 days. Missing days show zero, empty history is clear and only the owner can view the report. Destination changes retain earlier counts.

- [ ] Design it (spec): `/architect daily scan history`

### 19. Private Static formats · planned · needs a decision

Add WiFi, Contact (vCard), Email, Phone and Text to the generator. Explain that scanning a network code reveals the encoded details. (basis: Brief §§2, 4 and 9. These formats share the same privacy boundary)

**Done when:** A decoder recovers escaped Unicode and multiline values. Capacity errors keep the input intact. Static values stay only in device memory during generation and never enter requests, URLs, logs, tracking or saved drafts.

- [ ] Design it (spec): `/architect private static formats`

### 20. Messaging and social links · planned · needs a decision

Support WhatsApp numbers with optional messages and supported social profiles in both modes. (basis: Brief §4. Reuse the website journey after defining each format)

**Done when:** Both forms produce valid web links and preserve special characters. Static stays local. Editable uses the same confirmed creation, ownership and destination rules as Website.

- [ ] Design it (spec): `/architect messaging and social links`

### 21. Pro folders · planned · needs a decision

Help owners organize codes without changing their public links. (basis: Brief §§2 and 6. Folder ownership must follow code ownership)

**Done when:** Folder names are unique per owner. Only Pro can organize codes. Downgrade preserves assignments and upgrade restores access. No account can use another owner’s folder.

- [ ] Design it (spec): `/architect pro folders`

### 22. Link reports · planned · needs a decision

Give visitors a way to report suspicious short links and show what happens next. (basis: Brief §§3, 6 and 8. Human review follows at launch)

**Done when:** The public form records the referenced link, category, optional description and review state. It acknowledges receipt without claiming that review happened. A report alone does not change the link.

- [ ] Design it (spec): `/architect link reports`

### 23. Public pages and draft policies · planned

Keep the generator above the FAQ and provide clear navigation to pricing, accounts and tools. Label privacy and terms as drafts awaiting review. (basis: Brief §§3, 4 and 9. Follow the common page design)

**Done when:** The generic generator alias leads home. Public pages have distinct titles and descriptions. Private screens, demo data and redirects stay outside the sitemap. Every visible control works or explains why it is disabled.

- [ ] Build it: `/develop public pages and draft policies`
