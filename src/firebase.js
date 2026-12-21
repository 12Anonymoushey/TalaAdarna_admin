// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDrALbM_Ytg8mt1iNKVBqmaGHwYhDMLgfc",
  authDomain: "talaadarna-admin.firebaseapp.com",
  projectId: "talaadarna-admin",
  storageBucket: "talaadarna-admin.firebasestorage.app",
  messagingSenderId: "505531100871",
  appId: "1:505531100871:web:313b2bdc3aefaec176d8e2",
  measurementId: "G-ETFFHP551Z"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getFirestore(app);

export { app, analytics, auth, db };