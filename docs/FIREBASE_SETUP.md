# Firebase Authentication & Real-Time Firestore Setup Guide
**A.H. School & Academy (Kacha Khuh Campus)**

Both your **Windows Desktop (`.exe`)** and **Android Mobile (`.apk`)** apps are built with **Firebase Authentication** and **Cloud Firestore (with Offline Persistence)**.

## Step 1: Create Your Firebase Project (Free Spark Plan)
1. Go to [Firebase Console](https://console.firebase.google.com/) and click **Add project** (e.g. `ah-school-kacha-khuh`).
2. In the left sidebar, go to **Build → Authentication → Get started**:
   - Enable **Email/Password** sign-in provider.
   - *(Optional)* Create your Super Admin user directly, or just log in once with `abdulaziz@admin` / `admin51214` in the app and the app will auto-register it in Firebase Auth!
3. In the left sidebar, go to **Build → Firestore Database → Create database**:
   - Choose **Start in production mode** (or test mode), select a region (e.g., `asia-south1`), and click **Create**.
   - Paste the rules from `firestore.rules` into the **Rules** tab and click **Publish**.
4. Go to **Project Settings (gear icon) → General → Your apps → Web app (`</>`)**:
   - Register a web app (e.g., `AH SMS`).
   - Copy the `firebaseConfig` JSON (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).

## Step 2: Connect the App (Zero Re-Build Needed!)
1. Open the Desktop `.exe` or Mobile `.apk`.
2. On the **Login Screen** (or via the **Server / Firebase** button in the top bar), paste your `firebaseConfig` JSON (or fill in the fields) and click **Save & Connect Firebase**.
3. As soon as Firebase is connected:
   - Every **Student**, **Teacher**, **Clerk**, and **Accountant** login uses **Firebase Authentication** (`<login_id>@ahschools.local` or email).
   - Every change (admissions, fees, payments, attendance, homework, marks, timetable, notices, events, ID cards) syncs **instantly in real time** via Firestore `onSnapshot` across all Desktop and Mobile devices!
   - If internet goes down, Firestore's **local offline cache** keeps everything working and syncs automatically when internet returns.
