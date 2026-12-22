# TicketAssist 0.6.2 · Booking Mode

In a separate Edge test profile, the live TTD dashboard exposed 20 primary service cards. The Special Entry Darshan card opened the sign-in screen. Booking Mode detected sign-in was needed and declined automatic fill. After user login the session indicator recognized signed-in controls. The interactive test build displayed Angapradakshinam's monthly countdown, one ready profile and the signed-in slot calendar at /apd/slot-booking. Added an explicit /apd/ service match following that observation. No slots selected by the assistant, no transaction or payment submitted. The test-only launch helpers are excluded from the package.

A real queue, OS notification delivery, sound playback and automatic entry on a live blank pilgrim form were not verified. Run node tests/booking-mode.cjs for simulated queue transitions, opt-in controls and family order. The browser fixtures exercise form filling separately.

# 0.5.4 draft

Separate draft, not installed during booking. During read-only observation of the prior installed version, the queue changed to a calendar, then two blank pilgrim rows. Both gender fields became populated, both proofs showed Aadhaar and both numbers contained 12 digits before review. No payment observed.

# TicketAssist 0.5.3

The original live Arjitha form showed the two selected profiles' genders, Aadhaar Card for both, and distinct 12-digit entries. The separate live form had both genders and Aadhaar selections when inspected, but the sample action reported existing names for both rows and skipped them. This is not a clean live automatic-fill pass. No booking or payment was submitted.

Local Chrome checks passed for 15 form cases, 17 feature checks and two popup checks including direct Aadhaar entry, defaulting both rows and withholding a number if TTD resets the proof. Both worker suites passed.

# TicketAssist 0.5.2 live retest

In signed-in Chrome, navigated from the TTD dashboard to Arjitha Sevas, Sri Govindarajaswamy Temple, Unjal Seva for two. Reproduced the failure on a blank form, then repeated the dashboard route with the updated worker. A temporary popup action supplied synthetic profiles to the same fill handler as Instant fill. No booking, subscription or payment was submitted.

- All 15 initially blank fields showed the expected values. Each row retained its name, age, gender, photo proof and distinct placeholder number. Gender was Female then Male. Both proof menus selected Aadhaar Card. The selections remained after closing the popup.
- The other five fields were email, city, state, country and PIN. This form had no mobile input. Proof controls initially appeared disabled. Placeholder IDs only test entry, never identity validity. Different proof types were tested locally.
- Sapthagiri Magazine retained all 11 expected values, including mobile, gender, magazine language and state. The extra sample profile was correctly reported as having no matching row.
- No open dates were visible on the checked Angapradakshinam, Srivari Special Entry, Sri PAT Special Entry or Homam calendars. Electronic DIP returned to the dashboard. Both virtual participation flows, accommodation and Kalyanavedika showed agreement screens. Local registration was closed. Senior and differently abled darshan required eligibility selection. No multi-pilgrim autofill result is claimed for those routes.
- Chrome loaded the release with the temporary sample action removed. All 13 local form checks and 17 feature checks passed, along with dropdown worker and reminder tests.
- Other entries in the earlier service inventory below are historical observations. They are not a certification that every service accepts pilgrim autofill.

# TicketAssist 0.5.1

The redesigned popup was tested locally with sample data. Earlier live checks with two synthetic profiles selected both genders and Aadhaar Card on Seva Electronic DIP. TTD rejected the placeholder numbers. Arjitha Seva filled names, ages and shared contact fields but left gender and ID proof unselected. Check those fields manually. No booking was submitted.

# TicketAssist 0.4.1 live retest

Signed-in desktop Chrome, Sapthagiri Magazine Subscription. The installed extension used a synthetic profile passed by a temporary test button into the same fill handler as Instant fill. All eleven fields matched. TTD enabled Continue and the popup reported no issues.

- Automatically selected Female, English and Andhra Pradesh.
- Entered name, age, ten-digit mobile, both address lines, city and PIN code.
- Verified the default country India. Changing the country was not tested.
- Left subscription type and cost unchanged. No submission, payment, OTP or booking.
- Confirmed the debugging banner disappeared and the form was blank again after refresh, apart from portal defaults. Removed the test button for release.

This result covers the signed-in Sapthagiri form. Other service details steps and different dropdown designs remain unverified.

## Earlier TicketAssist 0.4.0 verification · 20 December 2026

The signed-in portal was open in the in-app browser. Desktop Chrome had the unpacked extension and a separate session that was signed in for the Sapthagiri test. The following are portal navigation and field observations. They do not certify end-to-end extension autofill for every service.

Official entry points used were https://ttdevasthanams.ap.gov.in/home/dashboard and https://ttdevasthanams.ap.gov.in/home/more-services. The first lists 20 cards. The second lists 25, including six labels absent from the first. Several labels share routes.

| Service entry | Observed signed-in step |
| --- | --- |
| Seva Electronic Dip | Instructions and agreement |
| Arjitha Sevas | Temple, seva and availability |
| Online Sevas (Virtual Participation) | Instructions and agreement |
| Angapradakshinam | /apd/slot-booking calendar |
| Differently Abled/Sr.Citizen Darshan | Category and availability |
| Special Entry Darshan | Calendar and optional extras |
| Accommodation | Instructions and agreement |
| Special Entry Darshan (Ammavari Temple) | Calendar |
| Sri Srinivasa Divyanugraha Homam | Arjitha slot selection |
| Sri PAT Virtual Seva | Virtual instructions and agreement |
| Sapthagiri Magazine | Personal details and address. Dummy name and gender retained. Bulk age entry cleared on blur. Individual keystrokes displayed 34. Reloaded to clear test data. |
| Angapradakshinam (for Locals) | Closed registration notice |
| Swamyvari (e-hundi) | Offering form, excluded |
| SV Pranadana Trust Donations - USSES | Donation landing page, excluded |
| Ammavari (e-hundi) | Offering form, excluded |
| Donor/USSES Privileges | Legacy sign-in tab |
| Kalyanavedika | Instructions and agreement |
| Panchagavya Products | Legacy sign-in tab |
| Kalyanamandapam | Legacy sign-in tab |
| TTD Temples | Temple search directory |
| Srivari Temple(Virtual), Tirumala | Virtual instructions and agreement |
| Sri Padmavathi Ammavari Temple(Virtual), Tiruchanoor | Virtual instructions and agreement |
| SRIVANI and Other Trust Donations | Directory stayed open, no details form verified |
| Diaries/Calendars/Panchangam | Directory stayed open, no details form verified |
| Lease and Rental Payments | Directory stayed open, no details form verified |
| Demand Collection Balance | Directory stayed open, no details form verified |

## Installed Chrome checks

Chrome reported 0.4.0 reloaded. Verified the dashboard selector, popup, saved profile list, schedule, page load timing and one test notification accepted by Chrome. The Sapthagiri shortcut activated the login dialog in signed-out Chrome. Neither the login dialog nor dashboard matched a pilgrim form. No credentials, OTP, CAPTCHA, slot, payment, declaration or submission was entered by the extension. No saved profile was used on the portal.

After sign-in, Chrome detected one Sapthagiri row. A temporary popup test action passed a synthetic profile through the extension's normal fill handler. The initial attempt triggered the Paste fallback. A pasted name was accepted and marked correct. After switching to the browser editing command, Instant fill retained the sample name, age and city. The custom gender dropdown required a manual selection, then all four fields showed checkmarks. Escape removed the helpers. Reload cleared the test fields. The sample action was removed from the release.

## Local checks

Ten browser form cases, fifteen feature checks and a popup smoke test passed with synthetic data. Worker checks simulated alarms, delivery and cancellation. The feature checks cover helper creation and cleanup, delayed resets, digit events, address lines, encryption, wrong-password rejection and schedule parsing. The OS notification appearing onscreen, real automatic updates and authenticated autofill on the remaining services remain unverified.
