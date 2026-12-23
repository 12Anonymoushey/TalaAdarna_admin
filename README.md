# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.
You can also try [the experimental native React Compiler support in plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md#rust-react-compiler) by using `compiler: true` in the plugin options instead of using the Babel plugin.

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## PDF materials

Use the **Mga Materyales** section to upload PDFs to Cloudinary and manage their
Firestore records. The app syncs these records from the `materials` collection.
Configure the `talaadarna` unsigned Cloudinary upload preset to accept raw PDF
uploads (`pdf` in allowed formats) and keep their delivery access public
(not authenticated/private); otherwise the app's direct PDF download can receive
HTTP 401. Changing the preset does not change existing assets, so make existing
PDFs public in Cloudinary or upload them again after changing the preset.
Users download PDFs from the app and can then open/share their saved copies
offline.

## Pag-unlad records

The Flutter app keeps quiz results and reading/search time logs in SQLite, then
syncs them to the `progress_records` collection when online. Records are grouped
by an anonymous Firebase Authentication installation ID; the app does not send
a user's name. Admins can inspect attempts, answer reviews, lesson mastery, and
study-time entries from the **Pag-unlad** section. Deleting a record marks it
deleted in Firestore; the app removes it from local progress the next time it
syncs.

For the `talaadarna-admin` Firebase project, enable **Authentication >
Sign-in method > Anonymous**, then deploy the Firestore rules in this
repository:

```shell
firebase deploy --only firestore:rules --project talaadarna-admin
```

The rules allow anonymous devices to access only their own progress records,
and password-authenticated admin sessions to view and soft-delete records.
Static dictionary content remains publicly readable by the app.

## Group quiz divisions

Admin-created quizzes are published as **Pangkatang Gawain**. Select Unang,
Ikalawang, or Ikatlong Bahagi when creating or editing a quiz; the app syncs
that division and shows it as a selectable filter. **Sariling Gawain** remains
the user's own quizzes and is not filtered by division.
