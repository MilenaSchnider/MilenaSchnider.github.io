# Security review: contact form

## Scope

Focused review of the public contact form and its Cloudflare email Worker, based on the repository state at the time of review. This report records the confirmed finding; it does not claim that every possible abuse scenario has been exhaustively tested.

## Finding

| #   | Severity | File                                | Lines     | Vulnerability                                                                                                                                                                                                                                            | Confidence |
| --- | -------- | ----------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | MEDIUM   | `contact-email-worker/src/index.ts` | 20, 34-39 | The public Worker sends an automatic confirmation to the email address supplied by the form, without server-side anti-abuse checks. This can be used to send unwanted messages from the site's sender address and harm its reputation or deliverability. | 9/10       |

The form's `type="email"` is browser-side validation only and cannot be relied on by the Worker. The Wrangler configuration restricts the sender address, but does not restrict recipients.

## Recommended mitigation

- Verify Cloudflare Turnstile tokens in the Worker before sending any mail.
- Rate-limit submissions by both source IP and recipient address.
- Keep confirmation messages brief and do not include the submitted message.
- Consider disabling automatic confirmations until effective abuse controls are in place.

Whether this exact Worker version is deployed and whether its `CONTACT_TO` setting is configured are deployment details not verifiable from the repository.
