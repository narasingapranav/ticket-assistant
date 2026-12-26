# TicketAssist 0.6.2 · Booking Mode

Choose **Booking Mode** under Pilgrims. Keep the control tab open and select the service and family. Choose the current selection to use the pilgrims checked in the popup. If IDs are password-protected, unlock in the Booking Mode tab. Stop or close the tab to discard the session. Avoid leaving an unlocked tab unattended.

**Start Booking Mode** opens one TTD window and monitors it for up to an hour. Sign in there. Use **Open service** on the control tab when ready. The monthly IST schedule uses the device clock. Sound alerts at 60, 30, 10 and 5 seconds depend on browser throttling, sound and sleep settings. The waiting timer follows visible TTD text. The session indicator reflects visible login or logout controls and cannot predict server expiry.

Optional automatic fill is off by default. It requires complete profiles, a recognized service, the same number of visible blank pilgrim rows and a stable form in the monitored tab. If any detail is unclear, check TTD and use Instant fill instead. Review every field. Handle slots, declarations, CAPTCHA, payment and submission yourself. Stopping leaves the TTD window open and does not undo fields already filled.

## Aadhaar validation

The local editor, incoming replies and Booking Mode check the 12-digit format and Verhoeff checksum. Existing invalid IDs are flagged for correction and withheld from fill. This check cannot verify ownership or issuance. No UIDAI lookup is performed.

## Family invitations

Under Pilgrims, open Request family details and create a link. Copy the entire link privately to one trusted person. Anyone with it can submit once for 1–8 people. Use the same browser profile and extension installation to check the reply within 24 hours. Create multiple links with optional local labels. Switch links using Active links. Chrome checks for encrypted replies every minute while notifications are enabled and links are active. Turn off reply alerts under Request family details to stop background checks. Review and save to create new pilgrims and select the new family. New invitations request a name, date of birth, gender and 12-digit Aadhaar per pilgrim. Age is recalculated at booking using the current date in India. The optional shared phone, email and postal address are copied to every imported profile. Review shows only the last four digits. Local ID encryption is automatic. A password lock is optional. Older invitations still require local ID entry. Revoking discards a pending reply.

The public TicketAssist Family site receives encrypted replies and invitation metadata. The form encrypts with AES-GCM and wraps the key with the public RSA-OAEP key in the URL fragment. The private key and read token stay in local extension storage. Clearing extension storage loses access. Expired replies become inaccessible, and physical cleanup of expired ciphertext is opportunistic. The service is separate from TTD.

The toolbar badge rounds up to minutes and shows seconds in the final minute. Open the popup for the portal countdown. Q means the queue is visible without a readable clock. Enable Queue alerts under Settings for Chrome notifications at 30, 10 and 5 seconds and when the same booking route shows a calendar or pilgrim details. The extension uses visible English queue wording and a minutes:seconds timer. Notifications depend on the OS, browser throttling and the portal layout. Test with a normal release before merging.

This feature does not shorten a queue or reserve tickets. No background requests, personal data, URLs or queue history are saved by the timer. Run node tests/booking-timer.cjs for the simulated countdown and worker checks. The standalone preview illustrates the stable version.

Unofficial local Chrome extension for entering saved pilgrim details on TTD. No voucher, account with the extension, tracking or remote profile storage.

## Encrypted backup

Turn on Automatic encrypted backups in Settings to keep three previous versions of your saved pilgrims and families, including family order and shared contact details. The extension saves a recovery point before changes to existing records, including deletion. Restore replaces the current records with the chosen version. The extension keeps the recovery points encrypted in this Chrome profile. They are cleared when you disable automatic backups, add or remove the ID lock, clear local data, or uninstall. The most recent family deletion also has a separate Undo action until dismissed, restored, or replaced by another deletion.

In Settings, use Encrypted backup to download a password-protected file of saved profiles and families. Unlock first if needed. Restore with the same backup password. Import adds missing profiles without overwriting existing ones. Duplicate Aadhaar conflicts stop the import. Invitations, keys and reminders are excluded. Keep your backup file and password safe before removing the extension or clearing browser storage.

Under Services, the countdown, service cards and reminder alarms use one schedule in IST. All scheduled releases repeat monthly. Earlier one-time dates and cached notices are ignored. Verify any changes on TTD.

Under Opening reminders, choose a service to set a monthly day and time. Use default restores its usual estimate or leaves it unscheduled if none is known. Months without the specified day are skipped. The SRIVANI estimate refers to darshan tickets only. Both Srivari virtual shortcuts share a monthly rule. Reminders reschedule automatically after opening. Run node tests/schedule.cjs for calendar checks.

## Installation

For an existing unpacked installation update the same directory and reload TicketAssist in chrome://extensions. Refresh TTD tabs before starting a booking. For a new copy, extract the ZIP, enable Developer mode and choose Load unpacked on the directory containing manifest.json. A different folder can create a different installation with separate profile storage.

## Add family

Select Add family, choose existing pilgrims or save new ones, then save the group. Four is the default size. Use the saved family selector to recall the members in saved order. Search by a member’s name or mobile. Edit family lets you check, uncheck or reorder members. The first checked name labels the family. Booking check flags basic issues but does not verify eligibility. Duplicate Aadhaar entries are rejected. The first selected member is the default shared contact. Check that the number of selected members matches the TTD form.

## Aadhaar entry

New profiles default to Aadhaar. Enter 12 digits directly. Spaces and hyphens are removed. Use Change ID type only for another document. Previously saved explicit proof types are retained. Instant fill checks the selected proof for the same pilgrim before entering the number. Review the number before continuing.

## Dropdowns and phone numbers

TicketAssist uses Chrome's debugger permission for native dropdown clicks. This is a broad browser permission. The implementation attaches only to the active HTTPS ttdevasthanams.ap.gov.in tab on a dropdown fill request. The worker checks the current form URL and original document even after dashboard navigation. The content script verifies the recognized field, then locates the exact matching visible option. The worker sends mouse clicks and detaches after each selection, including failures. Chrome can briefly display a debugging banner. If the debugger is unavailable, select the matching option manually.

A saved Indian mobile can include +91, spaces, hyphens or a leading zero. For Sapthagiri choose the magazine language in the first selected profile. Save state and country as displayed in the portal. Choose the subscription type and review the amount yourself.

## Using the extension

- Save profiles and select them in display order. Use Shared contact to select one person's contact details for the first row. A saved birth date calculates age today in India. Check any service-specific age cutoff.
- Open Services & opening reminders. Each shortcut goes through an official service card so TTD can set its flow. If a card changes or the browser blocks a secondary tab, choose the card manually. Sign in, select the date, add rows and handle agreements yourself.
- On the pilgrim step, click Instant fill or Paste mode. For Paste, click the button and press Ctrl+V or Cmd+V. Select tries the saved dropdown choice. A checkmark means the displayed value matched. Red means review it. For a red Choose button, open the TTD dropdown and choose the matching option manually. Esc removes helpers. They also expire in ten minutes or on navigation. A failed paste triggers a direct fill attempt on the same field if safe. If both methods fail, type manually. Popup copy buttons are available even without form detection.
- Review every field before you continue. Row recognition uses English labels, accessible names and common attributes. Locked rows still count. A conflicting name skips the row. Service-specific controls such as slots, transaction amounts and declarations remain manual. See LIVE-TESTS.md for actual coverage.

## Reminders and timing

Search the Services tab for a booking link. Expand the Opening reminders section to set times. Find Photo ID lock and Page timing in Settings. Enable reminders to request Chrome notifications 30, 15 and 5 minutes before an upcoming release. Keep Chrome running. Device sleep, browser throttling and system settings can delay or suppress alerts. Test delivery from the popup. Set the monthly day and time in IST or restore the default. The timer shows browser document load and an approximate first paint after supported service transitions. It cannot affect queue position.

## Privacy and updates

Chrome local storage holds profile details. ID numbers use a non-exportable AES key in extension IndexedDB by default. This protects stored values but anyone using the same Chrome profile can open the extension. Do not downgrade the same installation after encryption. Optional password protection uses Web Crypto AES-256-GCM, individual random IVs and a PBKDF2-SHA256 key derived from the password with a random salt and 600,000 iterations. Only the ID number is encrypted. Keep your password safe. There is no recovery. Unlock before editing. Closing the popup discards its key. Data already copied, displayed, or sent to an active helper may remain accessible. Use Escape and clear clipboard history on shared devices. Lock now also requests helper removal from open TTD tabs.

Unpacked copies require manual updates. For a future Chrome Web Store installation, Chrome supplies updates. TicketAssist defers its own update reload while TTD tabs are open. Chrome controls browser restarts. Changes appear in the popup.

## Development

Run node tests/worker.cjs and node tests/dropdowns.cjs. Serve the repository locally with python -m http.server 8041 --bind 127.0.0.1 and open /tests/forms.html, /tests/features.html and /tests/popup.html. These use synthetic profiles. No build step is required.

MIT license. See LICENSE.
