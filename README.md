# Ted Boss

Local image studio for uploading photos and extracting the person/clothing. The default prompt is **Extract body with clothes on clean background**. Results, history, and spend are stored on your machine.

## Stack

- Next.js App Router
- SQLite via Prisma
- Local OCR (Tesseract) + background fill — the photo is not regenerated
- Human segmentation — keeps body and clothing, removes text bars and decorations

## Setup

1. Copy environment values (already created as `.env.example`):

```bash
copy .env.example .env
```

2. Put your key in `.env`:

```
DATABASE_URL="file:./dev.db"
OPENAI_API_KEY=sk-...
```

3. Install, migrate, and run:

```bash
npm install
npx prisma migrate dev
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Access from other computers (public IP)

This machine’s address is **65.109.30.73**. The production server binds to all interfaces on port **3000**.

From another computer, open:

**http://65.109.30.73:3000**

On this server, start it with:

```bash
npm.cmd run build
npm.cmd start
```

or double-click `start-public.cmd`.

Windows must allow inbound TCP 3000. Node.js already has a Public firewall allow rule on this machine. If a remote browser still cannot connect, run `scripts\open-firewall.ps1` as Administrator.

If you use Hetzner Robot / Cloud Firewall, also allow inbound **TCP 3000** there. The app has no login, so anyone who can reach that URL can upload and spend OpenAI credit.

## Using the studio

- **Upload** — drag and drop PNG, JPEG, or WebP (20MB max each)
- **Dashboard** — edit the prompt, select sources (click, select all, or drop more files), press **Start**
- Results appear on the right. Download one file, selected files, or all as a zip
- The top bar shows lifetime handled image count and USD cost
- **History** — reopen past jobs and download again

Quality defaults to **normal coverage**. Wider coverage catches letter shadows; tighter coverage changes fewer pixels.

Processing is **local**: a human-segmentation model finds the person and clothing, then everything else is replaced with the image's main background color. Text bars, borders, and decorations are removed. Click a generated image to open it in a modal.

Uploads live in `data/uploads`, results in `data/outputs`, and metadata in `prisma/dev.db`.
