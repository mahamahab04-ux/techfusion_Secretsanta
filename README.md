AutoScan AI
AI-Assisted Vehicle Damage Assessment & Motor Insurance Claim Management
AutoScan AI is a web application designed to bring key motor-insurance and post-accident support activities into one place. It combines vehicle onboarding, photo-based damage assessment, image-authenticity checks, claim tracking, repair-cost estimation, spare-parts discovery, and mechanic lookup in a single interface.
Project note: AI-generated assessments and cost estimates are intended to support review. They should not be treated as a final insurance decision or a substitute for a qualified vehicle inspection.


Table of Contents
- Project Overview
- Core Features
- Technology Stack
- Application Modules
- How the Assessment Flow Works
- Project Structure
- Getting Started
- Environment Configuration
- Firebase Setup
- Available Scripts
- Security Considerations
- Team
- Future Enhancements

Project Overview
After a vehicle accident, users may need to document damage, understand possible repair costs, prepare claim information, find suitable repair support, and keep track of claim progress. These activities can involve multiple disconnected services and manual steps.

AutoScan AI aims to simplify this process through a unified digital workflow. Users can register and manage vehicle details, submit accident photos for assessment, review the generated report, and access related claim-support tools.
Project Goals
- Make vehicle and policy information easier to organize.
- Support photo-based vehicle damage assessment.
- Add image checks that can flag possible duplicate or manipulated submissions.
- Present estimated repair information in a structured format.
- Bring claim documents, parts discovery, and mechanic lookup together.
Core Features
1. User Authentication and Vehicle Onboarding
- Email/password and Google sign-in through Firebase Authentication.
- Guided onboarding for user and vehicle information.
- Support for multiple vehicle categories, including cars, two-wheelers, commercial vehicles, EVs, and autos.
- Motor-policy details and pre-accident vehicle photos can be recorded during onboarding.
2. Photo Authenticity Checks
The assessment workflow includes checks intended to identify suspicious or repeated image submissions:
- Perceptual-hash comparison to identify duplicate or reused images.
- EXIF metadata inspection, where metadata is available.
- Error Level Analysis (ELA) preview for possible image-editing clues.
- Gemini Vision-based comparison of submitted images with available vehicle reference information.
These checks provide indicators for review; they do not independently prove fraud or image authenticity.
3. AI-Assisted Damage Assessment
- Submit vehicle photos for AI-assisted analysis.
- Review detected damage information and suggested repair actions.
- View a 3D vehicle representation and damage-zone information.
- Review an estimated repair-cost breakdown, including applicable cost components and policy-related calculations.
4. Accident and Safety Support
- Live-camera capture support in the assessment flow.
- Crash-location selection using a map interface.
- Safety-stage information and accident-support prompts.
5. Insurance Claim Management
- View and track claim records.
- Maintain claim-related documents.
- Save and revisit claim drafts.
- Generate a downloadable PDF claim report.
- Provide a separate adjuster-facing review area with role-based access checks.
6. Spare Parts Discovery
- Browse the parts catalogue.
- Review available part categories and condition/tier information.
- Connect parts discovery with vehicle and claim context where supported by the application.
7. Mechanic Locator
- View mechanic locations on an interactive map.
- Browse the application’s curated mechanic data.
- Use live OpenStreetMap Overpass lookups where available.
- Review vehicle-related service filters and booking options provided by the interface.
8. AI Assistant and Settings
- Use the Gemini-powered assistant for in-app guidance.
- Configure Firebase and Gemini connection details through the settings/setup flow.
Technology Stack
Area	Technologies
Frontend	React 18, TypeScript
Build tool	Vite
Styling	Tailwind CSS
Routing	React Router
Authentication and data	Firebase Authentication, Cloud Firestore
File storage	Firebase Storage
AI integration	Google Gemini API (@google/genai)
3D rendering	Three.js, React Three Fiber, Drei
Maps	Leaflet, OpenStreetMap data
Charts	Recharts
Image metadata	Exifr
PDF generation	jsPDF, jsPDF AutoTable
UI motion and icons	Framer Motion, Lucide React
Application Modules
Route	Module
/login	User login
/signup	User registration
/onboarding	User and vehicle onboarding
/dashboard	Main dashboard and damage assessment
/claims	Claim tracking and claim records
/parts	Spare-parts catalogue
/mechanics	Mechanic locator
/documents	Claim document vault
/vehicles	Vehicle management
/drafts	Saved claim drafts
/adjuster	Adjuster review area
/settings	Application and service configuration
Protected application pages require authentication. Some pages also depend on completing the onboarding flow.
How the Assessment Flow Works
1. Create an account or sign in.
2. Complete onboarding by adding profile, vehicle, and policy information.
3. Add reference photos of the vehicle when prompted by onboarding.
4. Start an assessment and submit accident photos or use the camera capture flow.
5. Run image checks to look for duplicates, metadata anomalies, and other indicators.
6. Review the AI-assisted assessment and the displayed damage and repair information.
7. Continue with claim support by reviewing claim records, documents, parts, or mechanic information.
The exact information available in a report depends on the submitted photos and configured Firebase and Gemini services.

Project Structure
AutoScan AI/
├── public/
│   └── hero-autoscan.jpg
├── src/
│   ├── components/
│   │   ├── assessment/       # Assessment, camera, safety and 3D components
│   │   ├── common/           # Shared UI components
│   │   └── layout/           # Application layout
│   ├── context/              # Shared application state
│   ├── data/                 # Vehicle, parts and mechanic data
│   ├── pages/                # Application pages
│   ├── services/             # Firebase, Gemini, forensics and PDF services
│   ├── types/                # TypeScript types
│   ├── utils/                # Shared utility functions
│   ├── App.tsx               # Routes and application setup
│   ├── index.css             # Global styles
│   └── main.tsx              # Application entry point
├── .env.example              # Environment variable template
├── firebase.json             # Firebase deployment configuration
├── firestore.rules           # Firestore security rules
├── firestore.indexes.json    # Firestore indexes
├── storage.rules             # Firebase Storage rules
├── package.json
└── vite.config.ts
Getting Started


Prerequisites
Make sure the following are installed:
- Node.js (a current LTS release is recommended)
- npm (included with Node.js)
- A Firebase project
- A Google Gemini API key
1. Clone the Repository
git clone <your-repository-url>
cd "AutoScan AI"
Replace <your-repository-url> with the URL of your GitHub repository.
2. Install Dependencies
npm install
3. Create the Environment File
Create a file named .env.local in the project root and add the configuration values described in Environment Configuration.
4. Configure Firebase and Gemini
Complete the Firebase setup below and provide the Gemini API key. The application also includes an in-app setup flow for entering service configuration.
5. Start the Development Server
npm run dev
Open the local URL printed in the terminal by Vite (usually http://localhost:5178).
6. Create a Production Build
npm run build
To preview the production build locally:
npm run preview
Environment Configuration
Use .env.example as the template. Create .env.local and fill in the values from your Firebase web app configuration and Google AI Studio.
VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_firebase_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_firebase_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id

VITE_GEMINI_API_KEY=your_gemini_api_key
Only add the measurement ID if it is available in your Firebase configuration. Do not commit real secrets or private credentials to GitHub.
Firebase Setup
1. Create a project in the Firebase Console.
2. Register a web application and copy its configuration values into .env.local.
3. Enable Email/Password and Google providers under Firebase Authentication.
4. Add localhost to the authorized domains if it is not already listed.
5. Create a Cloud Firestore database.
6. Enable Firebase Storage.
7. From the project root, deploy the included rules and indexes using the Firebase CLI:
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
8. Create a Gemini API key in Google AI Studio and configure it using the environment variable or the in-app setup flow.
Adjuster Access
The adjuster area checks for an authenticated user with the appropriate custom role claim. To enable adjuster-specific access, configure the role: "adjuster" custom claim securely using the Firebase Admin SDK in a trusted server-side environment. Never place Admin SDK credentials in the frontend application.
Available Scripts
Command	Description
npm run dev	Starts the Vite development server.
npm run build	Runs the TypeScript build and creates the production bundle.
npm run preview	Serves the production build locally for preview.
Security Considerations
- Keep .env.local out of version control. The repository includes an .env.example template for required configuration keys.
- Never publish Firebase service-account credentials or other privileged secrets in frontend code.
- A VITE_ environment variable is included in the client-side bundle. Therefore, a Gemini API key placed in VITE_GEMINI_API_KEY must not be considered secret in a public production deployment.
- For production, route Gemini requests through a trusted backend such as Firebase Cloud Functions, or use an appropriately secured Firebase AI integration with App Check.
- Review and test Firestore and Storage security rules before deploying the application with real user data.
- AI assessments, image-forensics indicators, and repair estimates should be reviewed by qualified personnel before being used for insurance or repair decisions.
Team
This project is developed by:
S. No.	Team Member
1	Malini
2	Mahalakshmi
3	Monisha
Future Enhancements
Potential improvements include:
- Moving sensitive AI requests to a secured backend service.
- Expanding vehicle coverage and damage-assessment validation datasets.
- Improving the explainability and review workflow for AI-generated results.
- Adding more insurer and repair-network integrations.
- Improving accessibility, automated testing, and deployment monitoring.
Acknowledgements
Built with the React, Firebase, Google Gemini, and open-source web development ecosystems.
AutoScan AI — Bringing vehicle assessment and claim support into one connected workflow.