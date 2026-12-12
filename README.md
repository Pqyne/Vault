<p align="center">
  <img src="docs/assets/logo.png" alt="Vault Logo" width="260" />
</p>

# Vault - Offline Password & Notes Manager

A local-first, 100% offline desktop password and secure notes manager built with **React**, **Vite**, **Tailwind CSS**, and **Tauri (Rust)**.

## Download (Windows)

Download the standalone `.exe` and run it directly — no installation required:

**[Download Vault_Desktop_v1.2.0.exe](https://github.com/Pqyne/Vault/releases/latest/download/Vault_Desktop_v1.2.0.exe)** (or view [all releases](https://github.com/Pqyne/Vault/releases))

<p align="center">
  <img src="docs/assets/preview.png" alt="Vault UI Preview" width="100%" />
</p>

## Key Features

- **100% Offline & Local Encryption:** All passwords and notes are encrypted and decrypted locally on your device using **AES-256-GCM** via the WebCrypto API and stored in IndexedDB. No cloud sync or external servers.
- **Panic Mode (Plausible Deniability):** Configure an emergency password that opens a decoy vault with convincing fake accounts when entered under duress.
- **Progressive Cooldown Lockout:** Protects against brute-force attacks with exponentially increasing lockout timers after failed login attempts, resistant to system clock tampering.
- **Custom Folders & Icons:** Organize credentials into custom folders with dedicated icons (Personal, Work, Finance, Social, etc.).
- **Built-in Security Tools:**
  - Offline password strength meter (`zxcvbn`).
  - Encrypted JSON backup verifier.
- **Bilingual Support (EN / AR):** Full English and Arabic interface with automatic RTL/LTR layout adaptation.
- **Single-Instance Desktop App:** Configured with Tauri to prevent multiple instances and automatically register Windows Firewall rules during installation.

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, Framer Motion, Lucide Icons
- **Desktop:** Tauri (Rust)
- **Storage & Crypto:** WebCrypto API (AES-256-GCM), `localforage` (IndexedDB), `zxcvbn`

## Getting Started

### Prerequisites

- Node.js (v18+)
- Rust & Cargo (for Tauri desktop builds)

### Installation & Development

```bash
# Install dependencies
npm install

# Run web dev server
npm run dev

# Run Tauri desktop app in development mode
npm run tauri:dev
```

### Building for Production

```bash
# Build frontend
npm run build

# Build Windows desktop installer (.exe / .msi)
npm run tauri:build
```

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
