# Curiva

Curiva is a home-care booking platform for patients and families, doctors, nurses, and physiotherapists. It is a Digital Egypt Pioneers Initiative graduation project for cohort NXT26_ONL5_SWD2_S2.

## Project materials

- [Project documentation](docs/README.md) covers planning, stakeholder analysis, database design, and UI/UX.
- [Presentation and video demonstration](presentation/README.md) show a visit from service approval to booking completion.
- [Source code](https://github.com/RoberSamy1/Curiva) includes the React client, Express API, MongoDB data layer, and workflow tests.

The MVP supports provider discovery, credential and listing approval, appointment requests, weekly availability, reviews, and commission tracking. Administrators record payment status for completed visits. The sample workspace runs locally with fictional data and no MongoDB or email configuration. Sample account buttons work only in the local demo process.

## Try the local demo

Use Node.js 22.9 or later.

```sh
npm ci
npm run demo
```

Open [Curiva on localhost](http://127.0.0.1:3000). Under **Log in**, choose **Patient**, **Provider**, or **Admin** in the sample workspace. Sign out before moving to a different role in the same browser.

For a demonstration of the approval workflow, start as **Doctor** and open **Manage services**. Sign in as **Admin** to approve **Older adult care**, then sign in as **Patient** to find and book that service. The seeded price is EGP 600 and the default 15% commission is EGP 90 after completion.

To try the full workflow, request a nursing visit with **Nour Hassan** as the patient. As the provider, accept it under **Requests**, then mark it completed under **Schedule**. As the patient, leave a review from **My bookings**. The admin's **Overview** shows the recorded commission and lets you record whether payment was made. The verification queue also contains a fictional example provider and credential.

Use the heart on a provider to add them to **Saved providers**. Providers can set weekly hours under **Availability**. Patients then choose from one-hour appointment times over the next 60 days. Providers who accept proposed times can leave scheduled appointment times off. Confirming a booking reserves its hour.

Use **Services** to explore care categories and see matching providers. **Find care** opens the provider directory with service, city and rating filters and price sorting.

Choose **Doctor** on the demo login screen to open **Manage services**. A provider chooses a profession and uploads credentials under **Profile and credentials**. In **Manage services**, they can add catalog categories, set a price per visit, and describe the visit. The admin approves the provider profile, then reviews new categories under **Services awaiting review**. After approval, providers can update prices or pause individual listings. Existing bookings keep the price recorded when the patient requested the visit.

Demo changes persist in `.data/demo.json` on this computer. Use fictional details and documents when testing the demo.

## Run with MongoDB

Start a local MongoDB instance with `docker compose up -d mongo`, or use an existing MongoDB URI with the database name included. Copy `.env.example` to `.env`, set `MONGODB_URI`, and generate a JWT secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`.

```sh
npm ci
npm run build
npm start -- --static
```

For frontend development with live reload, run `npm run dev`. Patient and provider accounts use the sign-up form. To provision an admin, set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in the command environment and run `npm run admin:create`.

The app uses EGP and Egypt local time. Providers can manage accepted visits in **Schedule**. Booking status emails are enabled by setting both `SMTP_URL` and `SMTP_FROM`. The admin can record payment status after a completed visit.

## Build and test

```sh
npm run build
npm test
```

The integration test covers registration, role access, credential privacy, verification, booking transitions, commission rounding and retries, and duplicate reviews. To run it against MongoDB, set `CURIVA_TEST_MONGODB_URI` to a disposable empty database. The Express API is mounted under `/api/v1`.
