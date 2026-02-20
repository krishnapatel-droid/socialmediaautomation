# Blog Generator — Complete Setup & Deployment Guide

> **Scope:** This guide covers the `blog-generator` sub-project located at `social-media-automation/blog-generator/`.
> **Hosting model:** Direct Node.js process managed via **PM2 / systemd (systemctl)** — no Docker required.
> **Last stable Git commit used as reference:** `2b1447b` — _"Add environment configuration file and enhance server security"_

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Repository Structure](#2-repository-structure)
3. [Prerequisites](#3-prerequisites)
4. [Dependencies & Packages](#4-dependencies--packages)
5. [Environment Setup (.env)](#5-environment-setup-env)
6. [Step-by-Step Local Setup](#6-step-by-step-local-setup)
7. [Running the Server](#7-running-the-server)
8. [Hosting with systemd (systemctl) on Linux](#8-hosting-with-systemd-systemctl-on-linux)
9. [API Routes Reference](#9-api-routes-reference)
10. [Moving to a New PC in VS Code](#10-moving-to-a-new-pc-in-vs-code)
11. [Integrating MCP Server for Automated Flow](#11-integrating-mcp-server-for-automated-flow)
12. [Pushing to GitLab & Triggering CI/CD Pipeline](#12-pushing-to-gitlab--triggering-cicd-pipeline)

---

## 1. Project Overview

The **Blog Generator** is an AI-powered Node.js application that:

- Generates long-form SEO blog posts using OpenAI GPT-4 / Claude / Perplexity
- Selects and generates relevant images via Freepik, DALL-E, or Gemini
- Publishes finished blogs directly to **WordPress** (as draft or published)
- Generates banner graphics using **BannerBear** templates
- Supports **RAG (Retrieval-Augmented Generation)** via ChromaDB for context-aware writing
- Performs AI-detector bypass through content style variation and topic-aware content angles
- Uploads images to **AWS S3** and generates pre-signed URLs

The server runs on **port 3500** and serves a single-page HTML frontend (`index.html`) alongside a REST API backend.

---

## 2. Repository Structure

```
social-media-automation/
└── blog-generator/
    ├── backend/
    │   ├── config/
    │   │   └── company.js              # Company branding config (name, stats, URLs)
    │   ├── middleware/
    │   │   ├── auth.js                 # API key authentication middleware (disabled by default)
    │   │   └── index.js                # Middleware exports
    │   ├── routes/
    │   │   ├── blog.js                 # Blog generation endpoints
    │   │   ├── images.js               # Image generation / validation endpoints
    │   │   ├── socialMedia.js          # Social media content generation
    │   │   ├── wordpress.js            # WordPress publish endpoints
    │   │   ├── templates.js            # BannerBear template endpoints
    │   │   ├── trending.js             # Trending topics (SerpAPI)
    │   │   ├── news.js                 # News feed (NewsAPI)
    │   │   ├── factcheck.js            # Fact-check pipeline
    │   │   ├── research.js             # Research service endpoints
    │   │   ├── verification.js         # Claude-based content verification
    │   │   ├── rag.js                  # RAG / ChromaDB endpoints
    │   │   ├── instagram.js            # Instagram posting
    │   │   ├── facebook.js             # Facebook posting
    │   │   ├── linkedin.js             # LinkedIn posting
    │   │   ├── twitter.js              # Twitter/X posting
    │   │   └── socialMediaPosting.js   # Unified social posting
    │   ├── services/
    │   │   ├── blogService.js          # Core blog generation logic (~330 KB)
    │   │   ├── wordpressService.js     # WordPress REST API integration
    │   │   ├── freepikService.js       # Freepik image generation
    │   │   ├── dalleService.js         # DALL-E image generation
    │   │   ├── geminiImageService.js   # Google Gemini image generation
    │   │   ├── imageDescriptionService.js  # Context-aware image prompts
    │   │   ├── imageModelSelector.js   # Selects best image model per topic
    │   │   ├── imageValidationService.js   # Image relevance check (Claude API)
    │   │   ├── claudeVerificationService.js # Blog quality verification
    │   │   ├── ragService.js           # ChromaDB RAG implementation
    │   │   ├── researchService.js      # Perplexity research integration
    │   │   ├── sceneTemplateService.js # Scene/visual template library
    │   │   ├── promptOptimizerService.js  # DALL-E prompt optimization
    │   │   ├── trendingService.js      # Google Trends via SerpAPI
    │   │   ├── serpSearchService.js    # SerpAPI search wrapper
    │   │   ├── s3UploadService.js      # AWS S3 image upload
    │   │   ├── logoOverlayService.js   # Logo watermark on images
    │   │   ├── blogBannerBearService.js   # BannerBear blog banners
    │   │   ├── socialBannerBearService.js # BannerBear social banners
    │   │   ├── unifiedBannerBearService.js # Unified BannerBear wrapper
    │   │   ├── imageAnalysisService.js # Image content analysis
    │   │   ├── facebookService.js      # Facebook Graph API
    │   │   ├── instagramService.js     # Instagram Graph API
    │   │   ├── linkedinService.js      # LinkedIn API
    │   │   ├── twitterService.js       # Twitter v2 API
    │   │   ├── socialMediaPostingService.js # Cross-platform posting
    │   │   ├── socialMediaService.js   # Social content generation
    │   │   ├── factCheckService.js     # Fact-checking pipeline
    │   │   ├── newsService.js          # NewsAPI integration
    │   │   └── apiKeyValidationService.js  # Validates all API keys on startup
    │   ├── utils/
    │   │   ├── envCheck.js             # Checks required env vars on startup
    │   │   ├── imageRetryManager.js    # Retry logic for image generation
    │   │   ├── linkManager.js          # Internal link management for blogs
    │   │   └── titleFormulas.js        # SEO title generation formulas
    │   └── server.js                   # Express server entry point
    ├── js/
    │   ├── app.js                      # Main frontend application (~321 KB)
    │   └── modules/
    │       ├── apiClient.js            # Frontend API wrapper
    │       ├── blogEditor.js           # Blog editing UI logic
    │       ├── blogGenerator.js        # Blog generation UI flow
    │       ├── config.js               # Frontend config
    │       ├── duplicatePreventionManager.js
    │       ├── factChecker.js
    │       ├── newsApi.js
    │       ├── progressManager.js      # Progress bar/status updates
    │       ├── regenerationManager.js  # Image & section regeneration
    │       ├── templateSelector.js     # BannerBear template picker UI
    │       ├── trendingTopics.js       # Trending topics UI
    │       ├── utils.js                # Shared frontend utilities
    │       └── verificationManager.js  # Content verification UI
    ├── css/
    │   └── styles.css
    ├── Blog_template/                  # HTML blog templates
    ├── Social_Media_Templates/         # Social media post templates
    ├── credentials/                    # Google Cloud service account JSON (gitignored)
    ├── uploads/                        # Temporary image uploads (gitignored)
    ├── index.html                      # Single-page frontend
    ├── package.json
    ├── .env                            # Environment variables (gitignored — create manually)
    └── env.example.txt                 # Template for .env
```

---

## 3. Prerequisites

Install the following on the target machine **before** cloning the project:

| Tool | Minimum Version | Purpose |
|------|----------------|---------|
| **Node.js** | v18.x or v20.x LTS | Runtime |
| **npm** | v9+ (bundled with Node) | Package manager |
| **Git** | v2.x+ | Source control |
| **PM2** _(Linux server)_ | Latest | Process manager / auto-restart |
| **VS Code** _(dev machine)_ | Latest | IDE |

### Install Node.js (Ubuntu/Debian)

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # should print v20.x.x
npm -v
```

### Install PM2 globally

```bash
sudo npm install -g pm2
```

---

## 4. Dependencies & Packages

### Production Dependencies (`dependencies`)

| Package | Version | Purpose |
|---------|---------|---------|
| `@anthropic-ai/sdk` | ^0.71.2 | Claude AI API (blog verification, image validation) |
| `@aws-sdk/client-s3` | ^3.705.0 | AWS S3 — upload generated images |
| `@aws-sdk/s3-request-presigner` | ^3.705.0 | Generate pre-signed S3 URLs |
| `@chroma-core/default-embed` | ^0.1.9 | Default embeddings for ChromaDB |
| `axios` | ^1.11.0 | HTTP requests (Freepik, BannerBear, external APIs) |
| `bannerbear` | ^1.4.0 | BannerBear API — auto-generate banner graphics |
| `cheerio` | ^1.2.0 | HTML parsing (blog content extraction) |
| `chromadb` | ^3.3.0 | Vector database for RAG pipeline |
| `cors` | ^2.8.5 | Cross-Origin Resource Sharing middleware |
| `dotenv` | ^16.6.1 | Load `.env` file into `process.env` |
| `express` | ^4.21.2 | Web framework / REST API server |
| `express-rate-limit` | ^8.2.1 | Rate limiting (100 general / 30 AI per 15 min) |
| `express-validator` | ^7.3.1 | Input validation and sanitization |
| `google-auth-library` | ^10.5.0 | Google Cloud / Gemini authentication |
| `helmet` | ^8.1.0 | HTTP security headers (XSS, MIME sniffing) |
| `html-to-text` | ^9.0.5 | Convert HTML blog content to plain text |
| `oauth-1.0a` | ^2.2.6 | Twitter OAuth 1.0a signing |
| `openai` | ^4.104.0 | OpenAI API (GPT-4 blog generation, DALL-E images) |
| `sharp` | ^0.34.5 | Image processing — resize, compress, overlay logos |
| `twitter-api-v2` | ^1.27.0 | Twitter/X v2 API client |

> **Note on `sharp`:** This package compiles native binaries. On Linux servers, ensure `build-essential` and `libvips-dev` are installed: `sudo apt-get install build-essential libvips-dev`

### Development Dependencies (`devDependencies`)

| Package | Version | Purpose |
|---------|---------|---------|
| `nodemon` | ^3.0.1 | Auto-restart server on file changes (dev only) |
| `playwright` | ^1.58.0 | Browser automation for testing |

---

## 5. Environment Setup (.env)

Create a `.env` file inside `blog-generator/` (same level as `package.json`).
Copy from `env.example.txt` and fill in your values:

```bash
cp env.example.txt .env
```

### Required Variables (application will NOT start without these)

```env
# OpenAI — used for all blog generation and image description
OPENAI_API_KEY=sk-proj-...

# Freepik — used for all image generation
FREEPIK_API_KEY=FPSX...

# Server
PORT=3500
NODE_ENV=production
```

### Optional Variables (features degrade gracefully if missing)

```env
# Claude / Anthropic — used for blog verification and image relevance checking
CLAUDE_API_KEY=sk-ant-api03-...

# Perplexity — used for deep research mode
PERPLEXITY_API_KEY=pplx-...

# SerpAPI — used for Google Trends topics
SERPAPI_KEY=...

# NewsAPI — used for trending news topics
NEWS_API_KEY=...
```

### BannerBear Template Configuration

```env
BANNERBEAR_API_KEY=bb_ma_...
BANNERBEAR_PROJECT_API_KEY=bb_pr_...

# Blog banner templates (5 slots)
BANNERBEAR_BLOG_TEMPLATE_1=<template-uid>
BANNERBEAR_BLOG_TEMPLATE_1_NAME=1
BANNERBEAR_BLOG_TEMPLATE_2=<template-uid>
BANNERBEAR_BLOG_TEMPLATE_2_NAME=2
BANNERBEAR_BLOG_TEMPLATE_3=<template-uid>
BANNERBEAR_BLOG_TEMPLATE_3_NAME=3
BANNERBEAR_BLOG_TEMPLATE_4=<template-uid>
BANNERBEAR_BLOG_TEMPLATE_4_NAME=4
BANNERBEAR_BLOG_TEMPLATE_5=<template-uid>
BANNERBEAR_BLOG_TEMPLATE_5_NAME=5
```

### WordPress Configuration

```env
WORDPRESS_SITE_URL=https://your-wordpress-site.com/
WORDPRESS_USERNAME=your-wp-username
WORDPRESS_APP_PASSWORD=xxxx xxxx xxxx xxxx xxxx xxxx
WORDPRESS_DEFAULT_STATUS=draft
WORDPRESS_DEFAULT_CATEGORY=1
```

> Generate `WORDPRESS_APP_PASSWORD` from: **WordPress Admin → Users → Your Profile → Application Passwords**

### AWS S3 Configuration

```env
AWS_REGION=us-east-1
AWS_S3_BUCKET=your-bucket-name
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
S3_BUCKET_FOLDER=blog-images
S3_PRESIGNED_URL_EXPIRY=172800
S3_CACHE_CONTROL=max-age=31536000
```

### Google Cloud / Gemini Configuration

```env
# Path to your service account JSON file
GOOGLE_APPLICATION_CREDENTIALS=./credentials/your-service-account.json
```

> Download the JSON from: **Google Cloud Console → IAM → Service Accounts → Keys**
> Place the file inside `blog-generator/credentials/` (this folder is gitignored)

### CORS & Security

```env
# Comma-separated list of allowed frontend origins
ALLOWED_ORIGINS=http://localhost:3500,https://yourdomain.com

# Optional: Enable API key authentication (see middleware/auth.js)
INTERNAL_API_KEY=your-32-char-random-string
```

Generate a secure key:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Company Branding Configuration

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

## 6. Step-by-Step Local Setup

### Step 1 — Clone the repository

```bash
git clone https://git.myonsitehealthcare.com/myonsite/social-media-automation.git
cd social-media-automation/blog-generator
```

### Step 2 — Create the `.env` file

```bash
cp env.example.txt .env
# Open .env and fill in your API keys
```

### Step 3 — Add Google Cloud credentials

```bash
mkdir -p credentials
# Copy your service account JSON into credentials/
# Example: credentials/quick-processor-88720-5177549cd127.json
# Update GOOGLE_APPLICATION_CREDENTIALS in .env to match the filename
```

### Step 4 — Install dependencies

```bash
npm install
```

> If `sharp` fails to build on Linux, run:
> ```bash
> sudo apt-get install -y build-essential libvips-dev
> npm install
> ```

### Step 5 — Verify environment variables

```bash
node -e "require('dotenv').config(); const {checkEnvironmentVariables} = require('./backend/utils/envCheck'); checkEnvironmentVariables();"
```

### Step 6 — Start the development server

```bash
npm run dev
# Server starts at http://localhost:3500
```

Open your browser at `http://localhost:3500`

---

## 7. Running the Server

### Development (with auto-restart on file changes)

```bash
npm run dev
# Uses nodemon — restarts automatically when you edit any .js file
```

### Production (direct Node.js)

```bash
npm start
# Equivalent to: node backend/server.js
```

### Health check endpoint

```
GET http://localhost:3500/health
```

Returns JSON with the status of all configured APIs:

```json
{
  "status": "OK",
  "timestamp": "...",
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

## 8. Hosting with systemd (systemctl) on Linux

This is the **non-Docker, production-grade** hosting method. The server handles `SIGTERM` and `SIGINT` gracefully for clean shutdowns.

### Option A — Using PM2 (recommended)

**Step 1 — Install PM2**

```bash
sudo npm install -g pm2
```

**Step 2 — Start the app with PM2**

```bash
cd /var/www/social-media-automation/blog-generator
pm2 start backend/server.js --name "blog-generator" --env production
```

**Step 3 — Save PM2 process list and enable auto-start on reboot**

```bash
pm2 save
pm2 startup
# Run the command that pm2 prints (it will look like:)
# sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u www-data --hp /home/www-data
```

**Step 4 — Common PM2 commands**

```bash
pm2 status                        # View running processes
pm2 logs blog-generator           # View live logs
pm2 restart blog-generator        # Restart the app
pm2 stop blog-generator           # Stop the app
pm2 delete blog-generator         # Remove from PM2
pm2 monit                         # Real-time monitoring dashboard
```

---

### Option B — Using systemd service file directly

**Step 1 — Create the service file**

```bash
sudo nano /etc/systemd/system/blog-generator.service
```

Paste the following (adjust paths and user as needed):

```ini
[Unit]
Description=AI Blog Generator - Node.js Application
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
SyslogIdentifier=blog-generator
Environment=NODE_ENV=production
EnvironmentFile=/var/www/social-media-automation/blog-generator/.env

[Install]
WantedBy=multi-user.target
```

**Step 2 — Enable and start the service**

```bash
sudo systemctl daemon-reload
sudo systemctl enable blog-generator
sudo systemctl start blog-generator
```

**Step 3 — Check status and logs**

```bash
sudo systemctl status blog-generator
sudo journalctl -u blog-generator -f        # Follow live logs
sudo journalctl -u blog-generator --since today
```

**Step 4 — Service management commands**

```bash
sudo systemctl restart blog-generator       # Restart
sudo systemctl stop blog-generator          # Stop
sudo systemctl disable blog-generator       # Disable auto-start
```

---

### Nginx Reverse Proxy (optional but recommended for production)

If you want to serve on port 80/443, set up Nginx:

```bash
sudo apt install nginx
sudo nano /etc/nginx/sites-available/blog-generator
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
sudo ln -s /etc/nginx/sites-available/blog-generator /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## 9. API Routes Reference

| Method | Route | Service | Description |
|--------|-------|---------|-------------|
| `POST` | `/api/blog/generate` | blogService | Generate a full blog post |
| `POST` | `/api/blog/regenerate` | blogService | Regenerate a specific section |
| `GET` | `/api/trending` | trendingService | Get trending topics from Google |
| `GET` | `/api/news` | newsService | Get trending news |
| `POST` | `/api/images/generate-blog` | imageModelSelector | Generate blog hero image |
| `POST` | `/api/images/generate-social` | imageModelSelector | Generate social media image |
| `POST` | `/api/images/generate-both` | imageModelSelector | Generate both images |
| `POST` | `/api/wordpress/publish` | wordpressService | Publish blog to WordPress |
| `GET` | `/api/templates` | templateRoutes | Get BannerBear templates |
| `POST` | `/api/verification/verify` | claudeVerificationService | Verify blog with Claude |
| `POST` | `/api/research` | researchService | Research a topic |
| `POST` | `/api/rag/query` | ragService | Query ChromaDB RAG |
| `GET` | `/health` | — | Health check with API status |

---

## 10. Moving to a New PC in VS Code

Follow these steps to move the entire project to a new Windows/Mac/Linux machine and continue development in VS Code.

### Step 1 — On the old machine: commit any pending changes

```bash
cd social-media-automation
git add .
git commit -m "WIP: save progress before machine migration"
git push origin dev-main
```

### Step 2 — On the new machine: install prerequisites

1. Install **Node.js v20 LTS** from https://nodejs.org
2. Install **Git** from https://git-scm.com
3. Install **VS Code** from https://code.visualstudio.com
4. Install recommended VS Code extensions:
   - `ESLint`
   - `Prettier`
   - `DotENV` (by mikestead)
   - `GitLens`
   - `REST Client` (for testing API endpoints)

### Step 3 — Clone the repository

```bash
git clone https://git.myonsitehealthcare.com/myonsite/social-media-automation.git
cd social-media-automation/blog-generator
```

### Step 4 — Restore the `.env` file

The `.env` file is gitignored and is NOT in the repository. You must manually transfer it:

- **Option A:** Copy `blog-generator/.env` from your old machine via USB / secure file transfer
- **Option B:** Recreate it using `env.example.txt` and re-enter all API keys

```bash
cp env.example.txt .env
# Edit .env with your actual keys
```

### Step 5 — Restore Google credentials

```bash
mkdir credentials
# Copy your service account JSON into blog-generator/credentials/
```

### Step 6 — Install dependencies

```bash
npm install
```

### Step 7 — Open in VS Code

```bash
code .
```

### Step 8 — Verify and run

```bash
npm run dev
# Open http://localhost:3500 in your browser
```

---

## 11. Integrating MCP Server for Automated Flow

MCP (Model Context Protocol) servers allow Cursor/VS Code AI agents to interact with your running application programmatically — enabling automated blog generation, testing, and publishing directly from the IDE.

### Step 1 — Understand what MCP adds

With an MCP server configured, you can:
- Ask the AI agent: _"Generate a blog about diabetes management and publish it to WordPress"_
- Automate batch blog generation through natural language prompts
- Have the AI validate and regenerate images without manually clicking the UI

### Step 2 — Create the MCP server configuration

Create a file at `.cursor/mcp.json` in your project root (or use the global `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "blog-generator-api": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-fetch"],
      "env": {
        "FETCH_BASE_URL": "http://localhost:3500"
      }
    }
  }
}
```

This exposes your running blog generator API to the AI agent inside Cursor.

### Step 3 — Add a dedicated MCP tools file (advanced)

For a richer integration, create `mcp-tools.js` in the project root:

```js
// mcp-tools.js — MCP tool definitions for blog generator
module.exports = {
  tools: [
    {
      name: "generate_blog",
      description: "Generate a full SEO blog post on a given topic",
      inputSchema: {
        type: "object",
        properties: {
          topic: { type: "string", description: "Blog topic" },
          template: { type: "string", enum: ["1","2","3","4","5"], description: "BannerBear template ID" }
        },
        required: ["topic"]
      }
    },
    {
      name: "publish_to_wordpress",
      description: "Publish a generated blog post to WordPress as draft",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string" },
          content: { type: "string" },
          status: { type: "string", enum: ["draft","publish"], default: "draft" }
        },
        required: ["title", "content"]
      }
    }
  ]
};
```

### Step 4 — Restart Cursor to load MCP servers

After creating `mcp.json`:
1. Close and reopen Cursor
2. Go to **Settings → MCP** to confirm the server appears
3. In Cursor chat, the AI can now call your blog generator API directly

---

## 12. Pushing to GitLab & Triggering CI/CD Pipeline

### Step 1 — Set up GitLab remote (if not already done)

```bash
git remote -v
# If no remote, add one:
git remote add origin https://git.myonsitehealthcare.com/myonsite/social-media-automation.git
```

### Step 2 — Create the `.gitlab-ci.yml` file

Create this file at the **repository root** (`social-media-automation/.gitlab-ci.yml`):

```yaml
stages:
  - install
  - test
  - deploy

variables:
  NODE_VERSION: "20"
  APP_DIR: blog-generator

# Cache node_modules between jobs
cache:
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
# TEST (health check + env validation)
# ─────────────────────────────────────────────
test:
  stage: test
  image: node:20-alpine
  script:
    - cd $APP_DIR
    - echo "Checking for required env vars..."
    - node -e "
        const required = ['OPENAI_API_KEY','FREEPIK_API_KEY'];
        required.forEach(k => {
          if (!process.env[k]) {
            console.error('Missing: ' + k);
            process.exit(1);
          }
        });
        console.log('All required vars present');
      "
  variables:
    OPENAI_API_KEY: $OPENAI_API_KEY
    FREEPIK_API_KEY: $FREEPIK_API_KEY

# ─────────────────────────────────────────────
# DEPLOY to production server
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
        pm2 restart blog-generator || pm2 start backend/server.js --name blog-generator --env production
        pm2 save
      "
  only:
    - dev-main
  environment:
    name: production
    url: https://your-domain.com
```

### Step 3 — Configure GitLab CI/CD Variables

In **GitLab → Repository → Settings → CI/CD → Variables**, add:

| Variable | Value | Protected | Masked |
|----------|-------|-----------|--------|
| `OPENAI_API_KEY` | `sk-proj-...` | Yes | Yes |
| `FREEPIK_API_KEY` | `FPSX...` | Yes | Yes |
| `DEPLOY_SSH_KEY` | Private SSH key (no passphrase) | Yes | Yes |
| `DEPLOY_SSH_KNOWN_HOSTS` | Output of `ssh-keyscan your-server-ip` | No | No |
| `DEPLOY_USER` | `www-data` or your server user | No | No |
| `DEPLOY_HOST` | `your-server-ip` or hostname | No | No |

> All secret API keys (Claude, Perplexity, BannerBear, social media tokens) should also be added here as protected + masked variables if they are used in deployment scripts.

### Step 4 — Add SSH public key to your server

On your local machine:
```bash
ssh-keygen -t ed25519 -C "gitlab-ci-deploy"
# Copy the public key:
cat ~/.ssh/id_ed25519.pub
```

On the server:
```bash
echo "paste-public-key-here" >> ~/.ssh/authorized_keys
```

### Step 5 — Push and trigger the pipeline

```bash
git add .
git commit -m "Add CI/CD pipeline configuration"
git push origin dev-main
```

Go to **GitLab → Repository → CI/CD → Pipelines** to watch the pipeline run.

### Pipeline Flow Summary

```
git push → GitLab detects push to dev-main
    ↓
[install] npm ci in blog-generator/
    ↓
[test]  Validate env vars present as CI variables
    ↓
[deploy] SSH into server → git pull → npm ci → pm2 restart
    ↓
Application live at https://your-domain.com
```

---

## Complete Workflow Summary (Quick Reference)

```
New PC Setup
────────────
1. Install Node.js v20 + Git + VS Code
2. git clone <repo>
3. cd blog-generator
4. cp env.example.txt .env  →  fill in API keys
5. mkdir credentials  →  copy Google service account JSON
6. npm install
7. npm run dev  →  open http://localhost:3500

MCP Integration
───────────────
1. Create .cursor/mcp.json with fetch server config
2. Restart Cursor
3. Use AI agent to call blog-generator API directly

GitLab CI/CD
────────────
1. Create .gitlab-ci.yml at repo root
2. Add all secret keys as GitLab CI Variables
3. Add deploy SSH key to production server
4. git push origin dev-main  →  pipeline triggers automatically
5. Pipeline: install → test → deploy (ssh + pm2 restart)
```
