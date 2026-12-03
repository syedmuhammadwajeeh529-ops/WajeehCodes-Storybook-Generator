# Nexus Gate authentication

Story Canvas AI uses Nexus Gate as its shared Wajeeh Codes identity provider.

## Local configuration

1. Configure and run the Nexus Gate API from the NexusGate-API repository.
2. In this repository, copy the root `.env.example` to `.env`. The existing npm server script loads this root file.
3. Set the Storybook MySQL values in `server/.env`.
4. Set `NEXUS_JWT_SECRET` to the exact same secret as Nexus Gate's server-side `JWT_SECRET`. Keep both secrets private.
5. In the frontend environment, set:
   - `VITE_NEXUS_AUTH_API_URL=http://localhost:4000`
   - `VITE_GOOGLE_CLIENT_ID=your-google-web-client-id`
6. Add `http://localhost:5173` to Nexus Gate's `CORS_ORIGINS` and Google's authorized JavaScript origins.
7. Start the backend and frontend using the existing project scripts.

For production, use HTTPS origins and configure the exact deployed frontend origin in both Nexus Gate CORS and Google OAuth settings. The browser only receives the public Google Client ID. Never expose `NEXUS_JWT_SECRET` or Nexus Gate's `JWT_SECRET` through a `VITE_` variable.

## Existing story records

The API adds a nullable `nexus_user_id` column to the existing `books` table when it first accesses the bookshelf. Existing rows are deliberately left NULL and are not visible, editable, or deletable through the authenticated API. They are not automatically assigned to the first account that signs in. This protects legacy stories until their owner is explicitly confirmed and a separate migration is approved.

New books are stored with the authenticated Nexus Gate user ID. Every list, read, update, and delete query is scoped to that ID. The API returns 404 for a book owned by another account.

## Authentication behavior

- Email/password and Google sign-in are handled by Nexus Gate.
- Google Identity Services renders the Google account chooser button when `VITE_GOOGLE_CLIENT_ID` is configured.
- The app stores the short-lived Nexus Gate access token in browser local storage and sends it only to the Nexus Gate API and this app's backend.
- Story generation endpoints remain separate from saved-book ownership; book persistence endpoints require a valid Nexus Gate token.
