# Social Media Automation — Complete Setup & Deployment Guide

> **Scope:** This guide covers all social media posting and content-generation capabilities within the `social-media-automation/blog-generator/` project.
> **Hosting model:** Direct Node.js process managed via **PM2 / systemd (systemctl)** — no Docker required.
> **Platforms covered:** Instagram, Facebook, Twitter/X, LinkedIn
> **Last stable Git commit used as reference:** `2b1447b` — _"Add environment configuration file and enhance server security"_

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Repository Structure (Social Media Components)](#2-repository-structure-social-media-components)
3. [Prerequisites](#3-prerequisites)
4. [Dependencies & Packages](#4-dependencies--packages)
5. [Environment Setup (.env) — Social Media APIs](#5-environment-setup-env--social-media-apis)
6. [Platform-by-Platform API Setup Guide](#6-platform-by-platform-api-setup-guide)
7. [Step-by-Step Local Setup](#7-step-by-step-local-setup)
8. [Running the Server](#8-running-the-server)
9. [Hosting with systemd (systemctl) on Linux](#9-hosting-with-systemd-systemctl-on-linux)
10. [Social Media Workflow — End to End](#10-social-media-workflow--end-to-end)
11. [API Routes Reference — Social Media](#11-api-routes-reference--social-media)
12. [Moving to a New PC in VS Code](#12-moving-to-a-new-pc-in-vs-code)
13. [Integrating MCP Server for Automated Flow](#13-integrating-mcp-server-for-automated-flow)
14. [Pushing to GitLab & Triggering CI/CD Pipeline](#14-pushing-to-gitlab--triggering-cicd-pipeline)

---

## 1. Project Overview

The **Social Media Automation** module is built into the same Node.js application as the Blog Generator. It automates:

- **Content Generation:** AI-generated social media captions and post copy for Instagram, Facebook, Twitter/X, and LinkedIn using GPT-4 and Claude
- **Image Generation:** Platform-specific sized images via Freepik, DALL-E, or Gemini, with optional BannerBear template overlays
- **Cross-Platform Posting:** Publish generated posts with images directly to all four platforms from a single interface
- **Trending Topics:** Pull trending topics from Google Trends (SerpAPI) or NewsAPI to suggest timely content
- **Image Regeneration:** Inline per-post image regeneration with custom description support
- **Template Selection:** Choose from 9 BannerBear social media templates for consistent branded visuals

The server runs on **port 3500** and is accessed via browser at `http://localhost:3500`.

---

## 2. Repository Structure (Social Media Components)

```
blog-generator/
├── backend/
│   ├── routes/
│   │   ├── socialMedia.js          # Content generation endpoints (AI-generated captions)
│   │   ├── socialMediaPosting.js   # Unified cross-platform posting
│   │   ├── instagram.js            # Instagram-specific routes
│   │   ├── facebook.js             # Facebook-specific routes
│   │   ├── linkedin.js             # LinkedIn-specific routes + OAuth callback
│   │   ├── twitter.js              # Twitter/X-specific routes
│   │   ├── images.js               # Social image generation
│   │   ├── trending.js             # Trending topic fetching
│   │   └── news.js                 # News-based topic suggestions
│   ├── services/
│   │   ├── socialMediaService.js       # Core AI content generation for all platforms
│   │   ├── socialMediaPostingService.js # Cross-platform post submission
│   │   ├── instagramService.js         # Instagram Graph API integration
│   │   ├── facebookService.js          # Facebook Graph API integration
│   │   ├── linkedinService.js          # LinkedIn API integration + token exchange
│   │   ├── twitterService.js           # Twitter v2 API integration
│   │   ├── imageDescriptionService.js  # Context-aware image prompt generation
│   │   ├── imageModelSelector.js       # Selects best image model per topic/platform
│   │   ├── imageValidationService.js   # Claude-powered image relevance validation
│   │   ├── freepikService.js           # Freepik image generation API
│   │   ├── dalleService.js             # DALL-E 3 image generation API
│   │   ├── geminiImageService.js       # Google Gemini image generation
│   │   ├── socialBannerBearService.js  # BannerBear social templates (9 slots)
│   │   ├── sceneTemplateService.js     # Visual scene templates (healthcare, tech, etc.)
│   │   ├── promptOptimizerService.js   # Optimizes image prompts for each AI model
│   │   ├── trendingService.js          # Google Trends via SerpAPI
│   │   ├── imageAnalysisService.js     # Analyzes images for social context
│   │   └── logoOverlayService.js       # Adds company logo watermark to images
│   ├── utils/
│   │   ├── imageRetryManager.js        # Retry logic for failed image generation
│   │   └── envCheck.js                 # Validates required env vars on startup
│   └── server.js                       # Routes registered here
├── js/
│   └── modules/
│       ├── app.js                      # Main frontend (social media tab logic)
│       ├── regenerationManager.js      # Per-post image regeneration UI
│       ├── templateSelector.js         # BannerBear template picker UI
│       ├── trendingTopics.js           # Trending topics UI panel
│       └── apiClient.js                # Frontend → backend API calls
├── Social_Media_Templates/             # HTML templates for social post preview
├── .env                                # All API keys (gitignored)
└── env.example.txt                     # Template for .env
```

---

## 3. Prerequisites

Install on the target machine before cloning:

| Tool | Minimum Version | Purpose |
|------|----------------|---------|
| **Node.js** | v18.x or v20.x LTS | Runtime |
| **npm** | v9+ (bundled with Node) | Package manager |
| **Git** | v2.x+ | Source control |
| **PM2** _(Linux server)_ | Latest | Process manager |
| **VS Code** _(dev machine)_ | Latest | IDE |

### Install Node.js (Ubuntu/Debian)

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # v20.x.x
npm -v
```

### Install PM2

```bash
sudo npm install -g pm2
```

---

## 4. Dependencies & Packages

### Production Dependencies (relevant to social media automation)

| Package | Version | Why It's Needed |
|---------|---------|----------------|
| `openai` | ^4.104.0 | GPT-4 for generating captions, DALL-E for images |
| `@anthropic-ai/sdk` | ^0.71.2 | Claude for caption refinement and image validation |
| `axios` | ^1.11.0 | HTTP calls to Instagram/Facebook/LinkedIn APIs |
| `twitter-api-v2` | ^1.27.0 | Twitter/X v2 API — tweet posting with media |
| `oauth-1.0a` | ^2.2.6 | Twitter OAuth 1.0a request signing |
| `google-auth-library` | ^10.5.0 | Gemini image generation authentication |
| `sharp` | ^0.34.5 | Image resizing for platform-specific dimensions |
| `bannerbear` | ^1.4.0 | BannerBear template rendering for social images |
| `@aws-sdk/client-s3` | ^3.705.0 | Upload images to S3 for shareable URLs |
| `@aws-sdk/s3-request-presigner` | ^3.705.0 | Pre-signed URLs for images shared to platforms |
| `express` | ^4.21.2 | REST API server |
| `express-rate-limit` | ^8.2.1 | Rate limiting (100 req / 15 min general; 30 for AI) |
| `helmet` | ^8.1.0 | Security headers |
| `cors` | ^2.8.5 | Cross-origin headers |
| `dotenv` | ^16.6.1 | Load `.env` into process |
| `cheerio` | ^1.2.0 | HTML content parsing |

### Development Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `nodemon` | ^3.0.1 | Auto-restart on file change |
| `playwright` | ^1.58.0 | End-to-end browser testing |

---

## 5. Environment Setup (.env) — Social Media APIs

Create `blog-generator/.env` by copying `env.example.txt`:

```bash
cp env.example.txt .env
```

### Core Requirements

```env
OPENAI_API_KEY=sk-proj-...
FREEPIK_API_KEY=FPSX...
PORT=3500
NODE_ENV=production
```

### Instagram Configuration

```env
# Get from: Meta for Developers → Your App → Instagram API setup
INSTAGRAM_APP_ID=your-app-id
INSTAGRAM_APP_SECRET=your-app-secret
INSTAGRAM_ACCESS_TOKEN=IGAAYasp...          # Long-lived page token
INSTAGRAM_BUSINESS_ACCOUNT_ID=24535...      # Instagram Business Account ID
```

> **Token validity:** Instagram long-lived tokens expire after **60 days**. You must refresh them manually or set up a cron job to refresh via the Graph API.

### Facebook Configuration

```env
# Get from: Meta for Developers → Your App → Facebook Login
FACEBOOK_APP_ID=your-app-id
FACEBOOK_APP_SECRET=your-app-secret
FACEBOOK_PAGE_ACCESS_TOKEN=EAAJ...          # Page access token (never-expiring if configured)
FACEBOOK_PAGE_ID=your-page-id
```

> **Note:** Facebook and Instagram share the same App ID and App Secret if you use a single Meta app.

### Twitter / X Configuration

```env
# Get from: developer.twitter.com → Your App → Keys and Tokens
TWITTER_API_KEY=your-api-key
TWITTER_API_SECRET=your-api-secret
TWITTER_ACCESS_TOKEN=your-access-token
TWITTER_ACCESS_TOKEN_SECRET=your-access-secret
TWITTER_BEARER_TOKEN=AAAAAAA...
```

> **Access level needed:** Your Twitter app must have **Read + Write** permissions to post tweets. Apply for **Elevated access** if you need to post media.

### LinkedIn Configuration

```env
# Get from: LinkedIn Developers → Your App → Auth tab
LINKEDIN_CLIENT_ID=your-client-id
LINKEDIN_CLIENT_SECRET=your-client-secret
LINKEDIN_ACCESS_TOKEN=AQUlzy...              # OAuth 2.0 access token
LINKEDIN_REDIRECT_URI=http://localhost:3500/callback
```

> LinkedIn tokens expire after **60 days**. To refresh:
> 1. Visit `http://localhost:3500` → LinkedIn tab → click "Re-authorize"
> 2. Complete the OAuth flow — the app redirects to `/callback` which displays your new code
> 3. Exchange the code for a new token via `POST /api/linkedin/exchange-token`

### BannerBear Social Templates

```env
BANNERBEAR_API_KEY=bb_ma_...
BANNERBEAR_PROJECT_API_KEY=bb_pr_...

# Social Media Template IDs (9 templates — map to your BannerBear template UIDs)
BANNERBEAR_SOCIAL_TEMPLATE_1=A37YJe5q...
BANNERBEAR_SOCIAL_TEMPLATE_1_NAME=1
BANNERBEAR_SOCIAL_TEMPLATE_2=qY4mReZp...
BANNERBEAR_SOCIAL_TEMPLATE_2_NAME=2
BANNERBEAR_SOCIAL_TEMPLATE_3=1eGqK9b3...
BANNERBEAR_SOCIAL_TEMPLATE_3_NAME=3
BANNERBEAR_SOCIAL_TEMPLATE_4=A37YJe5q...
BANNERBEAR_SOCIAL_TEMPLATE_4_NAME=4
BANNERBEAR_SOCIAL_TEMPLATE_5=1oMJnB5r...
BANNERBEAR_SOCIAL_TEMPLATE_5_NAME=5
BANNERBEAR_SOCIAL_TEMPLATE_6=Kp21rAZj...
BANNERBEAR_SOCIAL_TEMPLATE_6_NAME=6
BANNERBEAR_SOCIAL_TEMPLATE_7=w0kdleZG...
BANNERBEAR_SOCIAL_TEMPLATE_7_NAME=7
BANNERBEAR_SOCIAL_TEMPLATE_8=20KwqnDE...
BANNERBEAR_SOCIAL_TEMPLATE_8_NAME=8
BANNERBEAR_SOCIAL_TEMPLATE_9=y1vwRJZe...
BANNERBEAR_SOCIAL_TEMPLATE_9_NAME=9

BANNERBEAR_DEFAULT_SOCIAL_TEMPLATE=BANNERBEAR_SOCIAL_TEMPLATE_1
```

### AWS S3 (for image hosting before posting)

```env
AWS_REGION=us-east-1
AWS_S3_BUCKET=your-bucket-name
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
S3_BUCKET_FOLDER=social-images
S3_PRESIGNED_URL_EXPIRY=172800
S3_CACHE_CONTROL=max-age=31536000
```

### Google Cloud / Gemini (for image generation)

```env
GOOGLE_APPLICATION_CREDENTIALS=./credentials/your-service-account.json
```

### Optional AI APIs

```env
CLAUDE_API_KEY=sk-ant-api03-...      # Image relevance validation
PERPLEXITY_API_KEY=pplx-...          # Research-backed post copy
SERPAPI_KEY=...                       # Google Trends topics
NEWS_API_KEY=...                      # Trending news topics
```

### CORS & Server

```env
ALLOWED_ORIGINS=http://localhost:3500,https://yourdomain.com
INTERNAL_API_KEY=your-32-char-random-key   # Optional API auth
```

### Company Branding (used in generated post copy)

```env
COMPANY_NAME=MyOnsite Healthcare
COMPANY_WEBSITE=https://myonsitehealthcare.com
COMPANY_FOUNDED_YEAR=2017
COMPANY_PATIENTS_SERVED=50000
COMPANY_SATISFACTION_RATE=99
COMPANY_ONTIME_RATE=95
COMPANY_PRIMARY_SERVICE=on-site occupational health services
```

---

## 6. Platform-by-Platform API Setup Guide

### Instagram

1. Go to **https://developers.facebook.com**
2. Create or open your Meta App
3. Add the **Instagram** product to your app
4. In **Instagram → API Setup**, connect your Instagram Business Account
5. Generate a long-lived user token:
   - Exchange a short-lived token via: `GET https://graph.facebook.com/oauth/access_token?grant_type=fb_exchange_token&...`
6. Copy the **Business Account ID** (visible in Instagram settings under "About")
7. Set `INSTAGRAM_ACCESS_TOKEN` and `INSTAGRAM_BUSINESS_ACCOUNT_ID` in `.env`

**Permissions required:** `instagram_basic`, `instagram_content_publish`, `pages_read_engagement`

---

### Facebook

1. Go to **https://developers.facebook.com** → Your App
2. Add **Facebook Login** product
3. Under **App Roles**, add your Facebook account as a tester/admin
4. Generate a **Page Access Token** via Graph API Explorer:
   - URL: `https://developers.facebook.com/tools/explorer/`
   - Select your app → Get **Page Access Token** for your page
5. Copy **Page ID** from Facebook Page → About → Page Transparency
6. Set `FACEBOOK_PAGE_ACCESS_TOKEN` and `FACEBOOK_PAGE_ID` in `.env`

**Permissions required:** `pages_manage_posts`, `pages_read_engagement`, `publish_to_groups` (if posting to groups)

---

### Twitter / X

1. Go to **https://developer.twitter.com/en/portal/dashboard**
2. Create a Project and App (or use existing)
3. Under **App Settings → Keys and Tokens**:
   - Copy **API Key** and **API Key Secret**
   - Generate **Access Token** and **Access Token Secret** (with Read + Write)
   - Copy **Bearer Token**
4. Set all five Twitter variables in `.env`

**Access level needed:**
- Free tier: Read-only (cannot post)
- Basic ($100/mo): 1,500 tweet writes/month
- Pro: Higher limits

---

### LinkedIn

1. Go to **https://www.linkedin.com/developers/apps** → Create App
2. Under **Auth** tab:
   - Copy **Client ID** and **Client Secret**
   - Add Redirect URL: `http://localhost:3500/callback`
3. Under **Products** tab, request access to:
   - **Share on LinkedIn**
   - **Sign In with LinkedIn using OpenID Connect**
4. Authorize your app:
   - Start the server: `npm run dev`
   - Visit: `https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=YOUR_CLIENT_ID&redirect_uri=http://localhost:3500/callback&scope=openid%20profile%20w_member_social`
   - After approving, you will be redirected to `/callback` with the authorization code
   - Use the code to get an access token:
     ```bash
     curl -X POST https://www.linkedin.com/oauth/v2/accessToken \
       -H "Content-Type: application/x-www-form-urlencoded" \
       -d "grant_type=authorization_code&code=YOUR_CODE&redirect_uri=http://localhost:3500/callback&client_id=YOUR_CLIENT_ID&client_secret=YOUR_SECRET"
     ```
5. Copy the `access_token` from the response into `.env`

**Permissions (scope) needed:** `openid`, `profile`, `w_member_social`

---

## 7. Step-by-Step Local Setup

### Step 1 — Clone the repository

```bash
git clone https://git.myonsitehealthcare.com/myonsite/social-media-automation.git
cd social-media-automation/blog-generator
```

### Step 2 — Create `.env` with all social media keys

```bash
cp env.example.txt .env
# Open .env and fill in all platform API keys
```

### Step 3 — Add Google credentials (for Gemini image generation)

```bash
mkdir -p credentials
# Copy your Google Cloud service account JSON into credentials/
```

### Step 4 — Install dependencies

```bash
npm install
```

> On Linux, if `sharp` fails:
> ```bash
> sudo apt-get install -y build-essential libvips-dev
> npm install
> ```

### Step 5 — Verify API keys load correctly

```bash
node -e "
require('dotenv').config();
const keys = ['OPENAI_API_KEY','FREEPIK_API_KEY','INSTAGRAM_ACCESS_TOKEN','FACEBOOK_PAGE_ACCESS_TOKEN','TWITTER_API_KEY','LINKEDIN_ACCESS_TOKEN'];
keys.forEach(k => console.log(k + ': ' + (process.env[k] ? 'OK' : 'MISSING')));
"
```

### Step 6 — Start the development server

```bash
npm run dev
# Open http://localhost:3500 in your browser
# Navigate to the Social Media tab
```

---

## 8. Running the Server

### Development (with auto-restart)

```bash
npm run dev
```

### Production

```bash
npm start
# node backend/server.js
```

### Health check

```
GET http://localhost:3500/health
```

Returns API status for all configured services:

```json
{
  "status": "OK",
  "timestamp": "2026-02-19T00:00:00.000Z",
  "apis": {
    "openai": true,
    "freepik": true,
    "serpapi": true,
    "newsapi": true,
    "perplexity": false,
    "bannerbear": true,
    "claude": true,
    "chromadb": false
  }
}
```

---

## 9. Hosting with systemd (systemctl) on Linux

The server handles `SIGTERM` and `SIGINT` gracefully — both PM2 and systemd can manage shutdown cleanly.

### Option A — PM2 (recommended)

**Step 1 — Install PM2**

```bash
sudo npm install -g pm2
```

**Step 2 — Start the app**

```bash
cd /var/www/social-media-automation/blog-generator
pm2 start backend/server.js --name "social-media-automation" --env production
```

**Step 3 — Enable auto-start on boot**

```bash
pm2 save
pm2 startup
# Run the printed sudo command to register PM2 with systemd
```

**Step 4 — Common commands**

```bash
pm2 status                              # View all processes
pm2 logs social-media-automation        # Live logs
pm2 restart social-media-automation     # Restart
pm2 stop social-media-automation        # Stop
pm2 monit                               # Monitoring dashboard
```

---

### Option B — systemd service file

**Step 1 — Create the service**

```bash
sudo nano /etc/systemd/system/social-media-automation.service
```

```ini
[Unit]
Description=Social Media Automation - Node.js Application
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/social-media-automation/blog-generator
ExecStart=/usr/bin/node backend/server.js
Restart=always
RestartSec=10
StandardOutput=syslog
StandardError=syslog
SyslogIdentifier=social-media-automation
Environment=NODE_ENV=production
EnvironmentFile=/var/www/social-media-automation/blog-generator/.env

[Install]
WantedBy=multi-user.target
```

**Step 2 — Enable and start**

```bash
sudo systemctl daemon-reload
sudo systemctl enable social-media-automation
sudo systemctl start social-media-automation
```

**Step 3 — Check status and logs**

```bash
sudo systemctl status social-media-automation
sudo journalctl -u social-media-automation -f
```

---

### Nginx Reverse Proxy (for port 80/443)

```bash
sudo nano /etc/nginx/sites-available/social-media-automation
```

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3500;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_cache_bypass $http_upgrade;
        client_max_body_size 50m;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/social-media-automation /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## 10. Social Media Workflow — End to End

This describes the complete automated flow from topic selection to published posts:

```
Step 1 — Choose a Topic
  ├── Enter a custom topic manually, OR
  ├── Click "Get Trending Topics" → pulls from Google Trends (SerpAPI)
  └── Click "Get News Topics" → pulls from NewsAPI

Step 2 — Generate Social Media Content
  ├── AI generates platform-specific captions:
  │     ├── Instagram: short, emoji-rich, hashtag-heavy
  │     ├── Facebook: longer, conversational, link-friendly
  │     ├── Twitter/X: under 280 characters, punchy
  │     └── LinkedIn: professional tone, industry-focused
  └── Each post gets a unique content angle (avoids repetition)

Step 3 — Generate Images
  ├── Select a BannerBear template (9 options)
  ├── Image model is auto-selected by topic category:
  │     ├── Healthcare topics → Freepik (medical safe prompts)
  │     ├── General topics → DALL-E 3 or Gemini
  │     └── Fallback → Freepik
  ├── Image description is context-aware (topic + platform + awareness days)
  ├── Claude validates image relevance (retries up to 3 times if irrelevant)
  └── Logo overlay applied via sharp (optional)

Step 4 — Review & Edit
  ├── Edit any caption inline
  ├── Regenerate individual post images with custom description
  └── Regenerate captions per platform

Step 5 — Post to Platforms
  ├── Select one or more platforms (Instagram / Facebook / Twitter / LinkedIn)
  ├── Image is uploaded to AWS S3 → pre-signed URL generated
  └── Posts submitted via each platform's API
        ├── Instagram → Graph API /media → /media_publish
        ├── Facebook → Graph API /{page-id}/photos
        ├── Twitter  → twitter-api-v2 → uploadMedia + tweet
        └── LinkedIn → /ugcPosts endpoint (images via /assets)
```

---

## 11. API Routes Reference — Social Media

| Method | Route | Service | Description |
|--------|-------|---------|-------------|
| `POST` | `/api/social-media/generate` | socialMediaService | Generate captions for all platforms |
| `POST` | `/api/social-media/regenerate` | socialMediaService | Regenerate a single platform post |
| `POST` | `/api/images/generate-social` | imageModelSelector | Generate social-sized image |
| `POST` | `/api/images/generate-both` | imageModelSelector | Generate blog + social images |
| `POST` | `/api/social-posting/post` | socialMediaPostingService | Post to selected platforms |
| `POST` | `/api/instagram/post` | instagramService | Post to Instagram only |
| `POST` | `/api/facebook/post` | facebookService | Post to Facebook only |
| `POST` | `/api/linkedin/post` | linkedinService | Post to LinkedIn only |
| `POST` | `/api/twitter/tweet` | twitterService | Post to Twitter/X only |
| `GET` | `/api/templates/social` | templateRoutes | List BannerBear social templates |
| `GET` | `/api/trending` | trendingService | Get Google trending topics |
| `GET` | `/api/news` | newsService | Get trending news topics |
| `GET` | `/callback` | server.js | LinkedIn OAuth callback handler |
| `GET` | `/health` | server.js | API health check |

---

## 12. Moving to a New PC in VS Code

### Step 1 — Save all work on the old machine

```bash
cd social-media-automation
git add .
git commit -m "WIP: save progress before machine migration"
git push origin dev-main
```

### Step 2 — On the new machine: install prerequisites

1. **Node.js v20 LTS** — https://nodejs.org
2. **Git** — https://git-scm.com
3. **VS Code** — https://code.visualstudio.com

Recommended VS Code extensions for this project:
- `ESLint`
- `Prettier - Code formatter`
- `DotENV` (mikestead) — syntax highlighting for `.env` files
- `GitLens` — inline git blame and history
- `REST Client` — test API endpoints from `.http` files
- `Thunder Client` — lightweight Postman alternative in VS Code

### Step 3 — Clone the repository

```bash
git clone https://git.myonsitehealthcare.com/myonsite/social-media-automation.git
cd social-media-automation/blog-generator
```

### Step 4 — Transfer the `.env` file

The `.env` is gitignored and never committed. Transfer it manually:

- **Secure file copy (SCP):**
  ```bash
  scp user@old-machine:/path/to/blog-generator/.env ./blog-generator/.env
  ```
- **Or:** Copy file via USB / secure cloud storage / password manager
- **Or:** Recreate from `env.example.txt` and re-enter all keys

> **Important:** All social media access tokens (Instagram, Facebook, Twitter, LinkedIn) are in `.env`. If any tokens have expired, refresh them before testing.

### Step 5 — Transfer Google credentials

```bash
mkdir blog-generator/credentials
# Copy your service account JSON file into blog-generator/credentials/
```

### Step 6 — Install dependencies

```bash
cd blog-generator
npm install
```

### Step 7 — Open in VS Code and verify

```bash
code .
npm run dev
# Open http://localhost:3500 → Social Media tab
```

---

## 13. Integrating MCP Server for Automated Flow

MCP (Model Context Protocol) lets Cursor's AI agent interact directly with your running Social Media Automation API. This means you can say _"Generate and post 3 healthcare social media posts about flu season to Instagram and LinkedIn"_ and the AI will call your API and execute the full flow.

### Step 1 — Create the MCP configuration file

Create `.cursor/mcp.json` in your project root:

```json
{
  "mcpServers": {
    "social-media-api": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-fetch"],
      "env": {
        "FETCH_BASE_URL": "http://localhost:3500"
      }
    }
  }
}
```

### Step 2 — Define MCP tool schemas (advanced)

Create `mcp-social-tools.js` in the project root:

```js
module.exports = {
  tools: [
    {
      name: "generate_social_posts",
      description: "Generate AI social media captions for Instagram, Facebook, Twitter, and LinkedIn",
      inputSchema: {
        type: "object",
        properties: {
          topic: { type: "string", description: "Topic for the social posts" },
          template: { type: "string", enum: ["1","2","3","4","5","6","7","8","9"] }
        },
        required: ["topic"]
      }
    },
    {
      name: "post_to_platforms",
      description: "Post generated content to selected social media platforms",
      inputSchema: {
        type: "object",
        properties: {
          platforms: {
            type: "array",
            items: { type: "string", enum: ["instagram","facebook","twitter","linkedin"] }
          },
          caption: { type: "string" },
          imageUrl: { type: "string" }
        },
        required: ["platforms", "caption"]
      }
    },
    {
      name: "get_trending_topics",
      description: "Fetch current trending topics from Google Trends",
      inputSchema: {
        type: "object",
        properties: {
          category: { type: "string", description: "Topic category (e.g. healthcare, technology)" }
        }
      }
    }
  ]
};
```

### Step 3 — Make sure the server is running before using MCP

```bash
npm run dev
# Server must be running at http://localhost:3500 for MCP to connect
```

### Step 4 — Restart Cursor

1. Close and reopen Cursor
2. Go to **Settings → MCP** — confirm `social-media-api` appears
3. In Cursor Chat: _"Use the social-media-api to generate 2 posts about diabetes awareness for Instagram and post them"_

---

## 14. Pushing to GitLab & Triggering CI/CD Pipeline

### Step 1 — Verify your GitLab remote

```bash
git remote -v
# Should show: https://git.myonsitehealthcare.com/myonsite/social-media-automation.git
```

If missing:
```bash
git remote add origin https://git.myonsitehealthcare.com/myonsite/social-media-automation.git
```

### Step 2 — Create `.gitlab-ci.yml` at the repository root

```yaml
stages:
  - install
  - test
  - deploy

variables:
  NODE_VERSION: "20"
  APP_DIR: blog-generator

cache:
  key: "$CI_COMMIT_REF_SLUG"
  paths:
    - $APP_DIR/node_modules/

# ─────────────────────────────────────────────
# INSTALL
# ─────────────────────────────────────────────
install:
  stage: install
  image: node:20-alpine
  script:
    - cd $APP_DIR
    - npm ci
  artifacts:
    paths:
      - $APP_DIR/node_modules/
    expire_in: 1 hour

# ─────────────────────────────────────────────
# TEST — validate all social media env vars present
# ─────────────────────────────────────────────
test:
  stage: test
  image: node:20-alpine
  script:
    - cd $APP_DIR
    - |
      node -e "
        const required = ['OPENAI_API_KEY', 'FREEPIK_API_KEY'];
        const social = [
          'INSTAGRAM_ACCESS_TOKEN',
          'FACEBOOK_PAGE_ACCESS_TOKEN',
          'TWITTER_API_KEY',
          'LINKEDIN_ACCESS_TOKEN'
        ];
        const all = [...required, ...social];
        const missing = all.filter(k => !process.env[k]);
        if (missing.length) {
          console.error('Missing variables: ' + missing.join(', '));
          process.exit(1);
        }
        console.log('All required environment variables are present.');
      "
  variables:
    OPENAI_API_KEY: $OPENAI_API_KEY
    FREEPIK_API_KEY: $FREEPIK_API_KEY
    INSTAGRAM_ACCESS_TOKEN: $INSTAGRAM_ACCESS_TOKEN
    FACEBOOK_PAGE_ACCESS_TOKEN: $FACEBOOK_PAGE_ACCESS_TOKEN
    TWITTER_API_KEY: $TWITTER_API_KEY
    LINKEDIN_ACCESS_TOKEN: $LINKEDIN_ACCESS_TOKEN

# ─────────────────────────────────────────────
# DEPLOY — SSH into server, pull latest, restart
# ─────────────────────────────────────────────
deploy:
  stage: deploy
  image: alpine:latest
  before_script:
    - apk add --no-cache openssh-client rsync
    - eval $(ssh-agent -s)
    - echo "$DEPLOY_SSH_KEY" | tr -d '\r' | ssh-add -
    - mkdir -p ~/.ssh
    - echo "$DEPLOY_SSH_KNOWN_HOSTS" > ~/.ssh/known_hosts
  script:
    - |
      ssh $DEPLOY_USER@$DEPLOY_HOST "
        cd /var/www/social-media-automation/blog-generator
        git pull origin dev-main
        npm ci --omit=dev
        pm2 restart social-media-automation || pm2 start backend/server.js --name social-media-automation --env production
        pm2 save
      "
  only:
    - dev-main
  environment:
    name: production
    url: https://your-domain.com
```

### Step 3 — Configure GitLab CI/CD Variables

In **GitLab → Repository → Settings → CI/CD → Variables**:

| Variable | Description | Protected | Masked |
|----------|-------------|-----------|--------|
| `OPENAI_API_KEY` | OpenAI API key | Yes | Yes |
| `FREEPIK_API_KEY` | Freepik API key | Yes | Yes |
| `CLAUDE_API_KEY` | Anthropic Claude key | Yes | Yes |
| `INSTAGRAM_ACCESS_TOKEN` | Instagram long-lived token | Yes | Yes |
| `INSTAGRAM_BUSINESS_ACCOUNT_ID` | Instagram Business ID | No | No |
| `INSTAGRAM_APP_ID` | Meta App ID | No | No |
| `INSTAGRAM_APP_SECRET` | Meta App Secret | Yes | Yes |
| `FACEBOOK_PAGE_ACCESS_TOKEN` | Facebook page token | Yes | Yes |
| `FACEBOOK_PAGE_ID` | Facebook page ID | No | No |
| `FACEBOOK_APP_ID` | Facebook App ID | No | No |
| `FACEBOOK_APP_SECRET` | Facebook App Secret | Yes | Yes |
| `TWITTER_API_KEY` | Twitter API key | Yes | Yes |
| `TWITTER_API_SECRET` | Twitter API secret | Yes | Yes |
| `TWITTER_ACCESS_TOKEN` | Twitter access token | Yes | Yes |
| `TWITTER_ACCESS_TOKEN_SECRET` | Twitter access token secret | Yes | Yes |
| `TWITTER_BEARER_TOKEN` | Twitter bearer token | Yes | Yes |
| `LINKEDIN_CLIENT_ID` | LinkedIn client ID | No | No |
| `LINKEDIN_CLIENT_SECRET` | LinkedIn client secret | Yes | Yes |
| `LINKEDIN_ACCESS_TOKEN` | LinkedIn access token | Yes | Yes |
| `BANNERBEAR_API_KEY` | BannerBear master key | Yes | Yes |
| `BANNERBEAR_PROJECT_API_KEY` | BannerBear project key | Yes | Yes |
| `AWS_ACCESS_KEY_ID` | AWS access key | Yes | Yes |
| `AWS_SECRET_ACCESS_KEY` | AWS secret | Yes | Yes |
| `AWS_S3_BUCKET` | S3 bucket name | No | No |
| `AWS_REGION` | AWS region | No | No |
| `DEPLOY_SSH_KEY` | Private SSH key (no passphrase) | Yes | Yes |
| `DEPLOY_SSH_KNOWN_HOSTS` | Server SSH fingerprint | No | No |
| `DEPLOY_USER` | Server username | No | No |
| `DEPLOY_HOST` | Server IP or hostname | No | No |

### Step 4 — Add SSH key to your production server

On your local machine, generate a deploy key:
```bash
ssh-keygen -t ed25519 -C "gitlab-deploy-key" -f ~/.ssh/gitlab_deploy
cat ~/.ssh/gitlab_deploy.pub
```

On the server:
```bash
echo "paste-public-key-here" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

Get the server fingerprint for `DEPLOY_SSH_KNOWN_HOSTS`:
```bash
ssh-keyscan your-server-ip
# Paste the output into the GitLab variable
```

### Step 5 — Push to trigger the pipeline

```bash
git add .gitlab-ci.yml
git commit -m "Add CI/CD pipeline for social media automation"
git push origin dev-main
```

Go to **GitLab → CI/CD → Pipelines** to monitor progress.

---

### Pipeline Flow Summary

```
git push origin dev-main
         │
         ▼
  ┌─────────────┐
  │   INSTALL   │  node:20-alpine → npm ci in blog-generator/
  └──────┬──────┘
         │
         ▼
  ┌─────────────┐
  │    TEST     │  Verify all social media env vars are present
  └──────┬──────┘
         │
         ▼
  ┌─────────────┐
  │   DEPLOY    │  SSH → git pull → npm ci → pm2 restart
  └──────┬──────┘
         │
         ▼
  App live at https://your-domain.com
  Social Media Automation ready to post!
```

---

## Complete Workflow Summary (Quick Reference)

```
New PC Setup
────────────
1.  Install Node.js v20 + Git + VS Code
2.  git clone https://git.myonsitehealthcare.com/myonsite/social-media-automation.git
3.  cd blog-generator
4.  cp env.example.txt .env
5.  Fill in all social media API tokens (Instagram / Facebook / Twitter / LinkedIn)
6.  Fill in OPENAI_API_KEY, FREEPIK_API_KEY, BANNERBEAR keys, AWS keys
7.  mkdir credentials → copy Google service account JSON
8.  npm install
9.  npm run dev → open http://localhost:3500 → Social Media tab

Token Refresh (every 60 days for Instagram & LinkedIn)
──────────────────────────────────────────────────────
Instagram:  GET /oauth/access_token?grant_type=fb_exchange_token → update .env
LinkedIn:   Re-do OAuth flow → /callback → exchange code → update .env

MCP Integration in Cursor
──────────────────────────
1.  Create .cursor/mcp.json with fetch server pointing to http://localhost:3500
2.  Restart Cursor
3.  AI agent can now call your social media API directly via natural language

GitLab CI/CD
────────────
1.  Create .gitlab-ci.yml at repo root (3 stages: install → test → deploy)
2.  Add all API keys and tokens as protected CI/CD Variables in GitLab
3.  Generate SSH deploy key → add public key to server → add private key to GitLab
4.  git push origin dev-main → pipeline triggers automatically
5.  Pipeline SSHes into server → git pull → npm ci → pm2 restart blog app
```

---

## Token Expiry Reference

| Platform | Token Type | Expiry | Refresh Method |
|----------|-----------|--------|---------------|
| Instagram | Long-lived user token | 60 days | `GET /oauth/access_token?grant_type=fb_exchange_token` |
| Facebook | Page Access Token | Never (if configured correctly) | Re-generate from Graph API Explorer |
| Twitter/X | Access Token | Never (until revoked) | Regenerate in Twitter Developer Portal |
| LinkedIn | OAuth 2.0 Access Token | 60 days | Re-run OAuth flow at `/callback` |
| BannerBear | API Key | Never | Regenerate in BannerBear dashboard |
| OpenAI | API Key | Never (until revoked) | Regenerate in OpenAI platform |
