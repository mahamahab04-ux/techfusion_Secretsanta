# techfusion_Secretsanta
AutoScan AI - Vehicle Damage Detection 
AutoScan AI
AI-Assisted Vehicle Damage Assessment & Motor Insurance Claims Platform
AutoScan AI is a web application designed to support the motor-insurance claim journey. It brings vehicle records, accident-photo checks, damage assessment, repair-cost estimation, claim tracking, spare-parts discovery, and mechanic booking into one interface.
> **Project note:** AutoScan AI provides AI-assisted assessments and indicative estimates. It is a project prototype, not an insurer, certified vehicle-inspection system, or substitute for a professional inspection or an insurer's claim decision.
---
Overview
After an accident, vehicle owners may need to collect photographs, verify vehicle and policy details, understand the visible damage, estimate repair costs, and coordinate with a repair shop. AutoScan AI aims to make these steps easier through a guided digital workflow.
The application supports vehicle owners and insurance adjuster workflows, with a dashboard for managing vehicles and claims.
Key Features
1. Account access and vehicle onboarding
Email/password and Google sign-in through Firebase Authentication.
Guided profile and vehicle onboarding.
Support for car, bike, lorry, electric vehicle, and auto categories.
Store vehicle details, policy information, and reference photographs.
2. Accident photo authenticity checks
Perceptual image-hash comparison to identify possible duplicate or reused images.
EXIF metadata inspection for available capture date, device, software, and GPS information.
Error Level Analysis (ELA) preview and an anomaly score to help surface possible image edits.
Gemini Vision-assisted comparison of baseline and accident photographs, including vehicle and number-plate checks where supported.
3. Damage and safety assessment
AI-assisted identification and assessment of visible vehicle damage.
Damage severity and repair-action information.
Vehicle-specific 3D visualisation and zone-based damage views.
Safety assessment stages with suggested precautions.
4. Repair cost and claim support
Indicative parts, labour, paint, and GST calculations in Indian rupees (INR).
Policy-related values such as IDV, deductible, and No Claim Bonus (NCB) are used in claim calculations.
Claim records, status tracking, and saved assessment drafts.
Downloadable PDF claim packet.
5. Mechanic and spare-parts workflow
Spare-parts catalogue with OEM, aftermarket, and refurbished options.
Mechanic discovery with map-based results and filters.
Mechanic booking and parts-order workflow.
Crash-site location selection and emergency towing information.
6. Documents and adjuster workspace
Document vault for vehicle and claim-related files.
Adjuster page for reviewing claims (access depends on the configured user role).
AI claims assistant for questions about the active vehicle, policy, and claim context.
---
Technology Stack
Area	Technologies
Frontend	React 18, TypeScript
Build tool	Vite
Styling	Tailwind CSS
Routing	React Router
UI and animation	Lucide React, Framer Motion
3D visualisation	Three.js, React Three Fiber, Drei
Charts	Recharts
Maps	Leaflet, OpenStreetMap data
Authentication and cloud data	Firebase Authentication, Cloud Firestore, Firebase Storage
AI integration	Google Gemini API (`@google/genai`)
Image metadata	exifr
PDF generation	jsPDF, jsPDF-AutoTable
---
Application Pages
Route	Purpose
`/login`	Sign in
`/signup`	Create an account
`/onboarding`	Set up profile and vehicle
`/dashboard`	Main assessment dashboard
`/claims`	View and track claims
`/vehicles`	Manage registered vehicles
`/parts`	Browse spare parts
`/mechanics`	Find and book mechanics
`/documents`	Manage documents
`/drafts`	Continue saved assessments
`/adjuster`	Adjuster claim-review workspace
`/settings`	Configure Firebase and Gemini
Most application pages require authentication. The onboarding and settings pages have limited access before onboarding is complete.
---
Getting Started
Prerequisites
Node.js (LTS recommended)
npm
A Firebase project for cloud authentication and storage
A Google Gemini API key for Gemini-powered features
1. Clone the repository
```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd <YOUR_PROJECT_FOLDER>
```
2. Install dependencies
```bash
npm install
```
3. Configure environment variables
Create a file named `.env.local` in the project root. Use `.env.example` as the template:
```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=

VITE_GEMINI_API_KEY=
```
Add the configuration values from your Firebase Web App settings and Google AI Studio. Do not commit `.env.local` or publish private credentials.
The project also includes an in-app setup flow under Settings for connecting Firebase and Gemini.
4. Configure Firebase
In the Firebase console:
Create or select a Firebase project and register a Web App.
Enable the sign-in providers used by the project (Email/Password and Google).
Create a Cloud Firestore database.
Set up Firebase Storage.
Review and deploy the included Firestore rules, indexes, and Storage rules as appropriate for your Firebase project.
Firebase CLI deployment command:
```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
```
For the adjuster workspace, configure the appropriate trusted user role using a secure server-side Firebase Admin SDK process. Do not grant privileged roles from client-side code.
5. Start the development server
```bash
npm run dev
```
Open the local URL printed by Vite in your terminal (usually `http://localhost:5173`).
6. Create a production build
```bash
npm run build
```
To preview the production build locally:
```bash
npm run preview
```
---
Project Structure
```text
AutoScan AI/
├── public/                 # Static public assets
├── src/
│   ├── components/
│   │   ├── assessment/     # Camera, crash-site and assessment components
│   │   ├── common/         # Shared UI components
│   │   └── layout/         # Application layout
│   ├── context/            # Shared application state
│   ├── data/               # Vehicle, parts and mechanic catalogue data
│   ├── pages/              # Application route pages
│   ├── services/           # Firebase, database, Gemini and forensics logic
│   ├── types/              # TypeScript data types
│   └── utils/              # Utility functions
├── .env.example            # Environment variable template
├── firebase.json           # Firebase configuration
├── firestore.rules         # Firestore security rules
├── firestore.indexes.json  # Firestore indexes
├── storage.rules           # Firebase Storage rules
├── package.json
└── vite.config.ts
```
---
Data and Configuration Notes
When Firebase is configured, the application uses Firebase services for supported authentication, database, and file-storage workflows.
The source also contains a local-storage data path for running selected workflows without Firebase configuration. Local data is browser-specific and is not a cloud backup.
Gemini-powered functions require a valid Gemini API key. Some local forensic checks are implemented in the application and do not depend on Gemini.
Map and nearby-mechanic results depend on the availability of their external map/data services.
Security Considerations
Never commit `.env.local`, API keys, service-account files, or other secrets.
Firebase web configuration values are intended for client setup, but access must still be protected by correctly configured Firebase Security Rules.
A `VITE_` environment variable is bundled into client-side code. Do not treat a client-side Gemini key as secret in a public production deployment.
For production, route Gemini requests through a trusted backend (for example, a secured Cloud Function) or an appropriate Firebase AI integration, and apply authentication, App Check, quotas, and abuse protection.
Review Firestore and Storage rules against the application's actual access requirements before deployment.
Current Scope and Limitations
AI output, image-forensics signals, damage labels, safety suggestions, and repair-cost figures are indicative and may be inaccurate.
EXIF fields may be missing or stripped when images are shared, compressed, or captured as screenshots. Missing metadata alone does not prove fraud.
Image analysis cannot guarantee that a photograph is original or that all damage has been detected.
Mechanic listings, availability, prices, and booking information should be independently confirmed.
Final repair decisions, roadworthiness, claim eligibility, and settlement amounts must be determined by qualified professionals and the relevant insurer.
Future Enhancements
Add a secure backend layer for AI requests and sensitive operations.
Improve model evaluation using a labelled vehicle-damage dataset.
Add stronger audit trails and role-based access management.
Expand insurer and repair-network integrations.
Improve multilingual support and accessibility.
Team
Project: AutoScan AI  
Domain: Artificial Intelligence · Vehicle Damage Assessment · Motor Insurance Technology
Team Members
Malini
Mahalakshmi
Monisha
Team contributions: Project work is collaboratively carried out by all three members.
---
License
Add the license selected by the project team before distributing or reusing this project.
