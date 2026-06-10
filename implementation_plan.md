# AI Calibration & Compliance Assistant - Implementation Plan

This plan details the conversion of the existing AI Document Assistant ("DocuMind") into a premium **AI Calibration & Compliance Assistant**. The application will ingest calibration certificates (PDF, DOCX, XLSX), run them through a structured 7-stage AI-driven pipeline, evaluate standards compliance, check expiration dates, detect missing critical information, generate detailed reports, simulate real-time notification alerts, and allow standard conversational QA on the document.

---

## User Review Required

> [!IMPORTANT]
> **API Key Verification**
> The current project uses Hugging Face (`Qwen/Qwen2.5-7B-Instruct`) for LLM operations. We will query this model with a system prompt that enforces a JSON schema output. If the Hugging Face inference rate-limits or returns unstructured data occasionally, we will implement local fallback parsing to ensure stability.

> [!TIP]
> **Persisting Audited Instruments**
> We propose storing the list of previously audited instruments in `localStorage`. This allows the user to maintain a local calibration registry database directly on their browser, complete with search, filter, and the ability to re-open any historical document for conversational QA.

---

## Open Questions

> [!WARNING]
> **Simulating Alerts**
> The 7th step of the workflow is "Sends Alerts". Since there is no external SMS/Email integration provider set up in this repository, we will simulate this by:
> 1. Generating notification payloads (emails, text messages, system logs) customized to the certificate's results.
> 2. Presenting a beautiful real-time log terminal/drawer in the UI called "Alert Dispatcher" showing simulated logs (e.g. `[EMAIL] Sent compliance alert for Serial #1084A to admin@company.com...`).
> *Please confirm if you would like integration with any real email/alert services or if this simulation is sufficient for demonstration purposes.*

---

## Proposed Changes

### Calibration Core

#### [NEW] [types.ts](file:///d:/ai-doc-assistant/src/types/calibration.ts)
Create a TypeScript declaration file containing definitions for the parsed calibration data, standards check results, compliance warnings, and inventory.

```typescript
export interface CalibrationExtractedData {
  instrumentName: string;
  model: string;
  serialNumber: string;
  manufacturer: string;
  calibrationDate: string;
  dueDate: string;
  calibrationLab: string;
  testEngineer: string;
}

export interface StandardCheck {
  name: string;
  status: 'pass' | 'fail' | 'warning';
  details: string;
}

export interface MissingInfoWarning {
  field: string;
  critical: boolean;
  description: string;
}

export interface AlertLog {
  type: 'email' | 'sms' | 'slack' | 'system';
  recipient: string;
  subject: string;
  message: string;
  status: 'sent' | 'pending' | 'failed';
  timestamp: string;
}

export interface CalibrationResult {
  extractedData: CalibrationExtractedData;
  standardsChecked: StandardCheck[];
  missingInformation: MissingInfoWarning[];
  readingsCheck: {
    status: 'pass' | 'fail' | 'warning';
    details: string;
  };
  expirationCheck: {
    status: 'compliant' | 'expired' | 'warning';
    daysRemaining: number;
    details: string;
  };
  complianceReport: {
    passStatus: 'compliant' | 'expired' | 'warning';
    summary: string;
    recommendations: string;
  };
  alerts: AlertLog[];
}

export interface ActiveInstrument {
  id: string;
  fileName: string;
  instrumentName: string;
  serialNumber: string;
  dueDate: string;
  status: 'compliant' | 'expired' | 'warning';
  result: CalibrationResult;
  fileText: string;
  createdAt: number;
}
```

---

### Backend API

#### [NEW] [route.ts](file:///d:/ai-doc-assistant/src/app/api/calibrate/route.ts)
Create a new API route `/api/calibrate` that performs structured extraction and compliance assessment.
- **Workflow**:
  1. Accepts file upload (`file` key in `formData`).
  2. Extracts text based on extension (PDF, DOCX, Excel, TXT).
  3. Formulates a specialized system prompt detailing the instrument calibration verification constraints.
  4. Calls `CHAT_MODEL` (`Qwen/Qwen2.5-7B-Instruct` via Hugging Face inference) demanding a structured JSON response matching our calibration schema.
  5. Fallback validates the JSON output to handle any LLM format slip-ups.
  6. Calculates days remaining to calibration expiration based on the extracted `dueDate` vs current system date on the server.
  7. Stores text in memory/Pinecone for subsequent conversational QA.
  8. Returns the final `CalibrationResult` payload.

---

### Frontend Dashboard

#### [MODIFY] [page.tsx](file:///d:/ai-doc-assistant/src/app/page.tsx)
Revamp the frontpage into a premium Calibration and Compliance Assistant dashboard:
1. **Pipeline Stepper UI**:
   - Add a step-by-step visual stepper that animates dynamically as the file is processed.
   - Stage transitions:
     - *Upload* -> *Extracting* -> *Checking Standards* -> *Detecting Gaps* -> *Checking Expiry* -> *Compiling Report* -> *Dispatching Alerts*.
   - Each transition uses progress micro-animations and status colors (blue for active, green check for complete, orange/red for issues).
2. **Dashboard Layout (After Upload)**:
   - **Header**: Main instrumentation specs, compliance badge (Compliant, Expired, Warning), and progress indicators.
   - **Tabbed Workspace / Grid**:
     - **Tab 1: Compliance Certificate Summary**: Glassmorphic cards detailing the AI extraction, standards checked (ISO 17025 etc.), and missing information warnings.
     - **Tab 2: Interactive AI Auditor Chat**: A side-by-side RAG chat panel allowing users to chat with the AI about the document (queries like: "Are the standard tolerances met?", "Draft a correction letter for missing info").
     - **Tab 3: Notification Alerts Dispatcher**: Real-time mock log terminal showing logs of dispatched alerts (Email, SMS, Slack, Webhook).
3. **Audit History Registry**:
   - Display a sleek registry table of previously uploaded calibration files stored in `localStorage`.
   - Allows users to search, filter by status, and click a row to reload that specific audit/chat.

#### [MODIFY] [globals.css](file:///d:/ai-doc-assistant/src/app/globals.css)
Inject custom CSS classes for:
- Glowing compliance status indicators (compliant: emerald glow, warning: amber pulse, expired: red blink).
- Interactive pipeline steps (animations, lines connecting steps).
- Simulated alert dispatcher terminal styles.
- Calibration registry table formatting.

---

## Verification Plan

### Automated Tests
We will verify standard Next.js build compilation after the refactoring.
```powershell
npm run build
```

### Manual Verification
1. **Mock Upload Test**: Ingest a simulated PDF/Excel certificate.
2. **Stepper Validation**: Observe the 7 stages lighting up in order.
3. **Data Verification**: Ensure that the Serial Number, Calibration Date, Due Date, and Reference Standards are extracted correctly.
4. **Expiration Test**: Upload a certificate with an expired due date and check if it sets the global badge to "EXPIRED" and schedules critical warning alerts.
5. **Interactive Chat Test**: Ask the chatbot specific details (e.g. "What model of multimeter was used for calibration?") and verify RAG response correctness.
6. **Registry Check**: Reload the page to ensure historical results are saved and searchable.
