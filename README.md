# AeroMaintenance LM (v2.5) — Aircraft Maintenance Instructor & Diagnostics HUD

AeroMaintenance LM is an interactive, client-side, mobile-optimized aircraft maintenance assistant and flight diagnostics instructor. Powered by the Google Gemini API (`gemini-flash-lite-latest`), Vite, TypeScript, and Tailwind CSS v4, it acts as a digital co-pilot/instructor for aircraft technicians working with complex Aircraft Maintenance Manuals (AMMs).

Designed with a premium, high-tech "Aviation Cockpit HUD" aesthetic, this tool helps technicians upload manual sections, interactively chat with an AI specialist, dynamically map component relationships, and compile checklists.

---

## 🚀 Key Features

*   **AMM Manual Library**: Drag, drop, and manage PDF manuals locally. All PDF content is parsed directly in-browser using PDF.js.
*   **Aviation HUD PDF Viewer**: High-fidelity central PDF panel with programmatic jump-to-page functionality linked to AI chat citations.
*   **Subsystem Topology Mind Maps**: Generate and display interactive component/subsystem network graphs dynamically using `vis.js`.
*   **Technical Checklists**: Auto-compile structured troubleshooting, inspection, and safety checklists from manuals.
*   **AI Technical Assistant**: Chat with an expert aviation instructor trained to guide technicians through complex repairs using `gemini-flash-lite-latest`.
*   **Mobile-Optimized Viewport**: Responsive 3-column desktop layout that transforms into a sleek, swipeable bottom-nav interface for mobile phone screens.
*   **Visual Status Indicators**: LED connection lights indicating API key verification status and connection diagnostics.

---

## 🛠️ Architecture & Tech Stack

*   **Build Tooling & Bundler**: Vite 8.1.0, TypeScript
*   **Styles & Layout**: Tailwind CSS v4 (using the `@tailwindcss/vite` compiler plugin)
*   **PDF Parsing**: PDF.js (CDN-delivered in-browser extractor)
*   **Interactive Topology**: Vis.js (vis-network CDN standalone network renderer)
*   **Inference & AI Model**: Directly accesses Google Gemini API (`gemini-flash-lite-latest`)

---

## 📂 Project Structure

```
aeromaintenceLM project/
├── index.html          # Core layout, cockpit HUD, and vis.js/pdf.js dependencies
├── vercel.json         # Vercel routing / SPA redirection rules
├── package.json        # Build scripts, vite configurations, and Tailwind v4 dependencies
├── tsconfig.json       # TypeScript compiler settings
├── vite.config.ts      # Vite dev settings and Tailwind plugin setup
└── src/
    ├── main.ts         # PDF extraction logic, mind map generators, and Gemini API bindings
    └── style.css       # Cockpit styling themes, scanlines, and glowing LED animations
```

---

## 🔧 Installation & Local Setup

To run this project locally, ensure you have [Node.js](https://nodejs.org/) installed:

1. **Clone or Download the Repository**:
   ```bash
   git clone <your-repository-url>
   cd "aeromaintenceLM project"
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Run the Development Server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173/](http://localhost:5173/) in your web browser.

4. **Build for Production**:
   ```bash
   npm run build
   ```

---

## ⚡ Deployment (Vercel)

This project is pre-configured for seamless deployment to Vercel:

1. Push your repository to **GitHub**.
2. Go to [Vercel](https://vercel.com/) and click **Add New > Project**.
3. Import your GitHub repository.
4. Leave the default configurations (Framework Preset: *Other*, Build Command: `npm run build`, Output Directory: `dist`).
5. Click **Deploy**.

---

## 🔐 Gemini API Key Usage

To query the AI, input your Gemini API Key in the top-right field of the application. 
*   Your API key is stored safely inside your browser's local storage and is sent directly to Google's official Gemini endpoint. No server proxies or third-party loggers are used.
*   Get a free Gemini API key on [Google AI Studio](https://aistudio.google.com/).
