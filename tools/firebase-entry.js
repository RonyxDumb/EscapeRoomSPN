export { initializeApp } from 'firebase/app';
export { getAuth, onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut, connectAuthEmulator } from 'firebase/auth';
export { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, doc, collection, getDoc, getDocFromServer, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, writeBatch, serverTimestamp, deleteField, increment, query, where, runTransaction } from 'firebase/firestore';
export const SDK_VERSION = '12.19.0';
