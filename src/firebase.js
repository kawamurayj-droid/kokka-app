import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyDhvcdtcM7b9iJPoHF4KWqNIJvuZUylXk8",
  authDomain: "kokka-attendance.firebaseapp.com",
  databaseURL: "https://kokka-attendance-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "kokka-attendance",
  storageBucket: "kokka-attendance.firebasestorage.app",
  messagingSenderId: "684857917907",
  appId: "1:684857917907:web:f06bce116e95ba51e7af26",
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
