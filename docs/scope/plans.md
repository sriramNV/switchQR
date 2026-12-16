# Keep links working after downgrade

[SwitchQR scope](index.md) · The second checkpoint protects printed codes when a plan changes.

## Plan changes

### 12. Pause and resume · planned · needs a decision

Let owners stop forwarding after confirmation, including on read only codes. Resuming restores only the last saved destination, without using a free slot. (basis: Your resume decision and brief §§2, 4 and 7)

**Done when:** Paused and restricted links show a neutral page with a report option and record no scans. Resume keeps the same address. An owner cannot lift a support restriction and a pause never releases quota.

- [ ] Design it (spec): `/architect pause and resume`

### 13. Demo billing and quotas · planned · needs a decision

Show account usage, plan status and cancellation dates. Simulate Free, Pro and expired Pro only in the local workspace. (basis: Brief §§2, 4, 6 and 9. Use the existing creation rules for every plan)

**Done when:** The simulator uses configurable limits of 3 and 100 and keeps Pro through the paid period. Concurrent requests cannot exceed either limit. No payment details are requested and hosted users cannot grant themselves Pro.

- [ ] Design it (spec): `/architect demo billing and quotas`

### 14. Choose three after expiry · planned · needs a decision

Let owners keep their printed links while deciding which three codes to manage. Separate permission to edit from the ability to forward. (basis: Your week one success measure and brief §§2 and 9. The choice must persist per account)

**Done when:** In the five code fixture all active links keep working before and after selection. A banner prompts a choice. Only the three saved choices allow edits, even after restart. Slots cannot rotate. Other codes allow download, pause and resume. Upgrading restores edits.

- [ ] Design it (spec): `/architect choose three after expiry`

### 15. Pricing and cancellation · planned · needs a decision

Compare Free and the proposed USD 9 per month Pro plan. Explain what happens to existing links, folders, designs and editing rights on expiry. (basis: Brief §§2 and 4. Confirm the words against the working downgrade flow)

**Done when:** Pricing matches the configured limits and available features. Plan choice leads to demo billing or an explicit reason checkout is disabled. The page avoids promises of perpetual service or unlimited redirects.

- [ ] Design it (spec): `/architect pricing and cancellation`
