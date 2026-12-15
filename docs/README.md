# Curiva project documentation

Digital Egypt Pioneers Initiative · NXT26_ONL5_SWD2_S2

Curiva is a web app for arranging home visits with verified doctors, nurses and physiotherapists. Patients discover services and request visits. Providers manage listings and appointments. Administrators verify credentials, review listings and record payment status.

## Project planning

The MVP addresses three questions for families arranging home care: who can provide the service, what does it cost, and when can they visit? The release goal is a complete sample workflow from provider approval through booking completion and review.

| Original milestone | Planned work | Evidence in this submission |
| --- | --- | --- |
| 9–15 November 2026 | Authentication, provider profile, and a 12 November profile demo | Patient and provider registration, role dashboards, profile and credential submission |
| 16–22 November 2026 | Search, verification, booking, and a 19 November booking demo | Filtered provider directory, approval queues, appointment requests, provider schedule, commission |
| 23–30 November 2026 | Reviews, admin reporting, integration and release, with a planned 26 November freeze | Reviews, booking and payment oversight, local test evidence and submission materials |

The dates are original roadmap targets. The submission verifies a local build and demo. Production deployment is outside the evidence provided here. The MVP records offline payment status. Online checkout, live chat, GPS, SMS/push, native mobile apps, insurance and localization are roadmap items.

| Acceptance check | Evidence |
| --- | --- |
| A service becomes bookable after approval | The doctor’s Older adult care listing appears in search after the admin approves it |
| A request progresses across roles | Patient requests a future slot. Provider accepts and completes the visit |
| Booking amounts remain consistent | Request saves the EGP price. Completion records commission using the configured rate |
| Reviews are tied to real booking records | Booking owner can review a completed visit once. Automated tests cover repeat submissions |
| Private credential files stay behind access controls | Automated integration tests cover owner/admin access and denial to other users |

## Stakeholder analysis

Influence and interest describe product workflow priorities. The matrix is based on the project roles and submission brief.

| Stakeholder | Influence / interest | Needs | Engagement and evidence |
| --- | --- | --- | --- |
| Patients and family caregivers | Medium / high | Provider verification, service price, usable phone layout and clear status | Validate discovery, booking and follow-up with the patient scenario |
| Doctors, nurses and physiotherapists | High / high | Clear onboarding, service pricing, availability and scheduling | Walk through Manage services, Requests and Schedule with sample providers |
| Platform administrators | High / high | Restricted credential access, review controls and payment records | Demonstrate profile and listing review queues plus booking oversight |
| Project team | High / high | Defined boundaries, reproducible setup and consistent data | Review milestones, test the demo and document operational boundaries |
| DEPI reviewers | High / medium | Accessible evidence, source code and a short explanation of the result | Provide documentation, repository and presentation links |

| Project risk | Mitigation in the MVP |
| --- | --- |
| An unapproved listing reaches patients | Public pages use approved providers and approved, active offerings |
| Two accepted visits overlap | Acceptance reserves the provider’s interval. A conflicting acceptance returns an error |
| A changed price affects an existing agreement | The booking snapshots the original price in integer minor units |
| Sensitive details are exposed during demo | Use fictional accounts, credentials and address. The API restricts access to private files and booking details |

## Database design

MongoDB is the standard application store. The local sample uses a file-backed JSON store with the same operations and key uniqueness rules used by the test workflow. Routes access data through a common store interface.

```mermaid
erDiagram
    USERS ||--o| PROVIDERS : owns
    USERS ||--o{ BOOKINGS : requests
    PROVIDERS ||--o{ BOOKINGS : receives
    BOOKINGS ||--o| REVIEWS : receives
    PROVIDERS ||--o{ REVIEWS : displays
    USERS ||--o{ FAVORITES : saves
    PROVIDERS ||--o{ FAVORITES : saved_as
```

| Collection | Identifiers and fields | Use |
| --- | --- | --- |
| `users` | `_id`, `email`, `name`, `passwordHash`, `role` | Account identity. Email is unique. Passwords are stored as bcrypt hashes |
| `providers` | `_id`, `userId`, profession, city key, status, revision, offering entries, availability, credential metadata and file contents | One profile per account. Structured provider-owned records are embedded here |
| `bookings` | `_id`, `patientId`, `providerId`, service, date/time, address, notes, `priceCents`, status, payment status, reservation and commission fields | Owns the visit state, saved price and billing record |
| `reviews` | `_id`, `bookingId`, `providerId`, rating, comment, public author first name, timestamp | A unique booking ID enforces at most one review per completed visit |
| `favorites` | `_id`, `patientId`, `providerId`, `savedAt` | A deterministic ID identifies each patient–provider pair |
| `settings` | `_id: commission`, `rate` | Stores the current commission rate, defaulting to 15% |

Provider discovery uses a compound index on verification status, city key and service. Booking lists use indexes on patient/date and provider/date. Accepted visits have unique partial indexes by provider and reserved time. Each booking references the provider profile and patient account. Relationships are enforced by Express routes. MongoDB `_id` values are strings, with UUIDs used for most records. Visit selection uses Africa/Cairo local time and stores the resulting instant as an ISO timestamp. Completion snapshots the commission rate and amount on the booking, keeping old records stable when settings change.

Implementation references: [data stores](../server/store.js), [booking rules](../server/bookings.js), [provider listing rules](../server/providers.js), [administration](../server/admin.js), and [authentication](../server/auth.js).

## UI/UX design

[Figma design file](https://www.figma.com/design/EoPrrKefO8mTvoORJWtEHq) · Five editable screens from the original design: home and search, provider profile, mobile booking, provider dashboard, and admin dashboard. The demo video shows the implemented release.

| Role | Main journey | Interface decisions |
| --- | --- | --- |
| Patient | Home → Find care → Provider profile → Visit details → My bookings | Service, city and rating filters first. Service-specific price and available time before address and notes. Status filters and completed-visit reviews in one workspace |
| Provider | Dashboard → Profile and credentials → Manage services → Requests → Schedule | Navigation follows daily work. Services show review and publication states. Weekly availability is separate from incoming requests |
| Admin | Overview → Verification and service queues → All bookings | Provider credentials and service approval are separate decisions. Status, price, commission and recorded payment appear together in the booking table |

The public UI uses a green primary action, high-contrast text, service cards, and repeated price and status treatments. It includes labeled controls, keyboard focus styles, a skip link, and responsive navigation. Loading, validation, empty states and missing pages have explicit messages. The presentation shows the rendered interface from the runnable app. The React routes and components are in [client/src](../client/src).

## Verification and evidence

- `npm run build` and `npm test` passed on Node.js 24 using the existing local dependencies. Both automated tests passed, including the integration workflow and Cairo date handling.
- The integration test covers approved listings, credential access, overlapping reservations, price snapshots, completion retries, commission rounding, and duplicate reviews.
- The sample accounts, records and screenshots are fictional. MongoDB and SMTP setup are documented in the [repository README](../README.md).
