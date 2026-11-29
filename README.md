# Cyber Trolling Detection Platform

An integrated full-stack Node.js + Express platform that connects to **10 major social media networks** via OAuth 2.0, ingests live user posts/comments, and automatically detects **cyberbullying, harassment, hate speech, threats, and trolling** using a multi-category NLP risk-scoring engine (with optional external Python ML model webhook support).

## Team Members
- **Shashank** (1WN24CS262)
- **Shreyas** (1WN24CS273)
- **Shreyas Ramesh Sugur** (1WN24CS274)
- **Shrikant Prashant Hiremath** (1WN24CS275)

## Key Capabilities
1. **Multi-Platform OAuth 2.0 + PKCE Connector**: Connects to X (Twitter), Facebook Pages, Instagram Business, Threads, LinkedIn, YouTube, TikTok, Reddit, Pinterest, and Discord with AES-256-GCM encrypted token storage and auto-refresh.
2. **Real-Time Cyber Trolling Detection Engine (`src/services/trollingDetector.js`)**:
   - Classifies text into severity levels: `SAFE`, `SUSPICIOUS`, `TROLLING`, and `SEVERE_HARASSMENT`.
   - Detects **Harassment/Insults**, **Threats/Violence**, **Hate/Slurs**, **Spam/Raid Patterns**, and **Aggressive Caps/Punctuation**.
   - Supports plugging in a Python ML classifier (`ML_MODEL_API_URL` in `.env`) or running standalone out of the box.
3. **Live Social Feed Scanner (`POST /api/trolling/scan-platform/:platform`)**: Pulls recent posts/comments from any connected social account and scans every item automatically.
4. **Interactive Moderation Dashboard (`public/index.html`)**: Connect social accounts, test live text/comment analysis, run automated social feed scans, and inspect flagged incidents.

## Quick Start

1. **Install Dependencies**
   ```bash
   npm install
   ```
2. **Configure `.env`**
   ```bash
   cp .env.example .env
   ```
   Add your OAuth `CLIENT_ID` and `CLIENT_SECRET` credentials in `.env`.
3. **Run the Server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:4000` in your browser.
