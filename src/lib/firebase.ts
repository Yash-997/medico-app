import { initializeApp, getApps, getApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Values come from .env (generated from google-services.json, not committed).
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = !!config.apiKey && !!config.databaseURL;

export const app = getApps().length ? getApp() : initializeApp(config);

// The React Native build of firebase/auth exports getReactNativePersistence; its typings don't.
const rnPersistence = (FirebaseAuth as unknown as {
  getReactNativePersistence: (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;
}).getReactNativePersistence;

function makeAuth() {
  try {
    // Keeps the user signed in between app launches
    return FirebaseAuth.initializeAuth(app, { persistence: rnPersistence(AsyncStorage) });
  } catch {
    return FirebaseAuth.getAuth(app); // already initialised (fast refresh)
  }
}

export const auth = makeAuth();
export const db = getDatabase(app);
