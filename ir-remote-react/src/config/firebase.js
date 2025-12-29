// Firebase Configuration
import { initializeApp } from 'firebase/app';
import { getDatabase, ref, set, get, onValue, update, remove, push } from 'firebase/database';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';

// Firebase config - Mevcut projeden alındı
const firebaseConfig = {
  apiKey: "AIzaSyAGJPvnaEo7ZkvnL6VadY1gTR7_MdFvD0I",
  authDomain: "ir-project-5e628.firebaseapp.com",
  databaseURL: "https://ir-project-5e628-default-rtdb.firebaseio.com",
  projectId: "ir-project-5e628",
  storageBucket: "ir-project-5e628.firebasestorage.app",
  messagingSenderId: "129917951462",
  appId: "1:129917951462:web:8e6035b4d15651710f0a27"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const database = getDatabase(app);
const auth = getAuth(app);

// Device ID
export const DEVICE_ID = "deneyap-mini-1";

// Database references helper
export const dbRef = (path) => ref(database, path);

// Export everything
export { 
  database, 
  auth, 
  ref, 
  set, 
  get, 
  onValue, 
  update, 
  remove, 
  push,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
};

export default app;
