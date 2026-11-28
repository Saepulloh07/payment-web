# DESIGN — Midtrans Payment Methods Redesign for Sagara Pay

## Phase 0: Brief

- **Subject**: Midtrans payment methods (QRIS and bank transfer/VA) for Sagara Pay
- **Audience**: Indonesian users making top-ups/payments via the Sagara platform
- **Site Job**: Display QRIS and bank transfer options professionally, enabling users to complete payments with clarity and trust
- **Constraints**: Must use existing Sagara design system tokens where possible; must work with existing Midtrans integration; must respect reduced motion; must be responsive from 320px to 1440px
- **Assumptions**: 
  - Existing Midtrans Snap integration (snap_token available)
  - Backend provides payment method data via API (type, method, qr_string, va_number, etc.)
  - Indonesian users expect local payment methods (QRIS, BCA, Mandiri, BNI, BRI, Permata)
  - No fake client logos or metrics will be invented

## Phase 1: Concept

I generated three concepts from different territories:

### Concept 1: "Peta Bayar" (Pay Map)
- **One sentence**: A clean, map-inspired layout where each payment method is a "destination" with QRIS as the fast route and bank VAs as regional stops across Indonesia.
- **Signature moment**: When a method is selected, its card lifts and expands inline showing method-specific instructions (QR scan for QRIS, VA number for banks) with an animated 180ms expand.
- **Emotion**: Confident and clear — the user always knows exactly what they're choosing and what happens next.
- **Motion verb**: "reveal like layers" — cards lift and unfold
- **Screenshot frame**: The moment a user taps "QRIS" and the card expands showing a large QR code with "Scan dari aplikasi pembayaran favorit" below
- **Anchor**: Depends on the fact that Midtrans QRIS works across hundreds of Indonesian e-wallets and banking apps

### Concept 2: "Bord Persepsi" (Perception Board)
- **One sentence**: An airport-departure-board-inspired grid displaying payment methods like flights, with clear timing, status, and "gate" (method) information — professional, scannable, time-aware.
- **Signature moment**: Hovering a method card reveals a preview of the payment instructions (QR preview or VA number) without navigating away.
- **Emotion**: Organized and efficient — information is immediately scannable, no clutter.
- **Motion verb**: "slide like film" — horizontal slide-in previews
- **Screenshot frame**: Hover over the QRIS "flight" reveals a QR code preview and "Scan dalam 5 menit" countdown
- **Anchor**: Depends on the fact that payment methods have expiry times and need clear visibility

### Concept 3: "Jalan Tepat" (Direct Path)
- **One sentence**: A minimal, focused layout that strips away distraction and presents QRIS and bank transfer as the two direct paths to topping up, each with its own visual language but unified system.
- **Signature moment**: The "Qris" path uses a subtle animated QR code that pulses once on selection; the "Bank VA" path shows a stylized bank icon with VA number.
- **Emotion**: Calm and deliberate — the user can decide quickly without noise.
- **Motion verb**: "settle like paper" — gentle settling animations
- **Screenshot frame**: Two large cards side by side — left: QRIS with pulsing QR, right: BCA VA with copyable number
- **Anchor**: Depends on the fact that QRIS and VA are the two most-used Midtrans methods in Indonesia

---
**Picked Concept**: "Peta Bayar" (Pay Map)

**Reason**: It balances originality (map metaphor for payment methods), fit (Indonesian users understand "destinations" for payment), feasibility (cards with inline expansions are straightforward with GSAP), and portability (the map metaphor can move to any payment context while keeping the same structure). It also gives us room to showcase the concept's core driver (scroll progress or chapter) while presenting two distinct method families.

## Phase 2: Art Direction System

### Palette
Following the existing Sagara design system tokens, adapted for this screen:

| Token | Hex | Role |
|---|---|---|
| `--bg` | `#F8FAFC` | Page background (light) / `#0B1020` (dark) |
| `--surface` | `#FFFFFF` | Card/surface background |
| `--border` | `#E2E8F0` | Input borders, dividers |
| `--text` | `#0F172A` | Primary text (light) / `#F1F5F9` (dark) |
| `--text-muted` | `#475569` | Secondary/placeholder text |
| `--primary` | `#4F46E5` | Primary action/primary buttons |
| `--primary-hover` | `#4338CA` | Primary hover |
| `--accent-qris` | `#10B981` | QRIS accent (green, associated with "fast" in Indonesian context) |
| `--accent-bca` | `#FF7849` | BCA accent (orange) |
| `--accent-mandiri` | `#3B82F6` | Mandiri accent (blue) |
| `--accent-bni` | `#8B5CF6` | BNI accent (purple) |
| `--accent-bri` | `#EC4899` | BRI accent (pink) |
| `--accent-permata` | `#A855F7` | Permata accent (purple-pink) |
| `--success` | `#16A34A` | Success states |
| `--focus-ring` | `0 0 0 3px rgba(79,70,229,.35)` | Focus ring |

### Type
- **Font family**: Manrope (sans-serif) for UI, JetBrains Mono for numeric/VA display
- **Fluid scale**: 
  - Display: 32-48px at 1440px, scaling down to 20px at 320px
  - Body: 16-18px with 1.45-1.6 leading
  - Small UI: 12-14px for captions, tags, metadata
- **Tracking**: Negative display tracking per size (e.g., -0.5% at 32px, -0.25% at 16px)
- **Leading**: 1.5 for body, variable for display sizes

### Grid & Rhythm
- **Column layout**: 12-column grid, 24px gutter
- **Desktop (≥ 1024px)**: 3-column method grid (methods wrap in rows of 3)
- **Tablet (≥ 640px)**: 2-column method grid
- **Mobile (< 640px)**: 1-column, full-width method cards
- **Section rhythm**: 
  - Header: full-width, tight padding
  - Methods section: 32px top/bottom rhythm
  - Aside/balance: 24px rhythm
  - Footer/cta: 32px rhythm

### Shape
- **Radius rule**: `sm 6px`, `md 10px`, `lg 14px` — consistent with existing system
- **Method cards**: `md 10px` radius, `border 1px` with `--border`
- **Buttons**: `lg 10px` radius

### Motion Language
- **Ease family**: GSAP's `ease` (custom ease configured for the project)
- **Duration hierarchy**: 
  - Micro: 150ms (hover, focus state changes)
  - Medium: 250ms (card expand, toggle)
  - Loader/transition: 400ms (page transitions)
  - Stagger: 20-80ms between items
- **Motion verb**: "reveal like layers" — cards lift and unfold when selected

### Composition Plan (ASCII wireframes per section)

**Section: Header**
```
┌─────────────────────────────────────────────┐
│  ← Kembali    Top Up Saldo                   │
│  [Dark/Light toggle]                        │
└─────────────────────────────────────────────┘
```

**Section: Payment Methods (desktop, 3-column)**
```
┌─────────────────────────────────────────────┐
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐ │
│  │  QRIS       │  │  BCA VA     │  │  Mandiri VA │ │
│  │  (pilihan)  │  │  (terpilih) │  │  (default)  │ │
│  └─────────────┘  └─────────────┘  └─────────────┘ │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐ │
│  │  BNI VA     │  │  BRI VA     │  │  Permata VA │ │
│  └─────────────┘  └─────────────┘  └─────────────┘ │
│  └─────────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```

**Section: Balance/Aside (mobile)**
```
┌─────────────────────────────┐
│  Saldo tersedia: Rp1.528.470 │
│                               │
│  Metode Pembayaran           │
│  ▸ QRIS — Scan dari e-wallet │
│  ▸ BCA Virtual Account      │
│  ▸ Mandiri Virtual Account  │
│  ▸ BNI Virtual Account       │
│  ▸ BRI Virtual Account       │
│  ▸ Permata Virtual Account  │
│                               │
│  [Lanjutkan Top Up]          │
└─────────────────────────────┘
```

### Explainer Figure
Not applicable for this section — the payment methods are direct actions, not a mechanism that needs explanation. The "how it works" is handled by the Midtrans Snap integration and the instructions that appear after selection.

**Genericness test**: If I gave a similar prompt to a generic model, would it land here? The existing TopUp page has a generic grid of method cards. The "Peta Bayar" concept changes this by: using the map/metaphor explicitly, adding the layer-reveal motion, adapting the color accents per bank, and ensuring the Indonesian locale is explicit (IDR, "Scan dari e-wallet" vs generic "Scan QR"). I've changed the color system to be bank-specific, added the metaphor explicitly, and made the motion intentional rather than generic toggle buttons.

## Phase 3: Build

I'll now implement the redesign following the awwwards Phase 3 build instructions.

### 3.1 Scaffold
The project already uses Vite + React, so I'll work within the existing stack.

### 3.2 Engine
I'll create the necessary engine files from `references/engine.md` and the adapter. Since the project already has framer-motion and some GSAP-adjacent behavior, I'll integrate GSAP with Lenis for smooth scroll and the motion engine.

### 3.3 Fonts
Using the existing font setup (@fontsource-variable/jetbrains-mono and @fontsource-variable/manrope). I'll add the Midtrans-specific font setup.

### 3.4 Tokens and Content
Write the tokens and content into the existing structure.

### 3.5 Compose pages
Redesign the TopUp page to implement the "Peta Bayar" concept.

Let me start implementing. First, let me check the current state and then modify the TopUp page.